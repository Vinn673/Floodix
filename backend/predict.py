import argparse
import json
from pathlib import Path

import cv2
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

HERE = Path(__file__).resolve().parent
IMG_SIZE = 320
DINO_SIZE = 322
MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)
DINO_CONFIG = HERE / "model" / "dinov2_small_config.json"


def resize_long(img, size=IMG_SIZE):
    h, w = img.shape[:2]
    s = size / max(h, w)
    return cv2.resize(img, (round(w * s), round(h * s)), interpolation=cv2.INTER_AREA)


def letterbox(img, size=IMG_SIZE):
    h, w = img.shape[:2]
    y0, x0 = (size - h) // 2, (size - w) // 2
    out = np.zeros((size, size) + img.shape[2:], dtype=img.dtype)
    out[y0:y0 + h, x0:x0 + w] = img
    return out, (y0, x0, h, w)


def normalize(img):
    x = (img.astype(np.float32) / 255.0 - MEAN) / STD
    return torch.from_numpy(x.transpose(2, 0, 1))


def dinov2_backbone(eager=False):
    from transformers import Dinov2Config, Dinov2Model
    cfg = Dinov2Config.from_json_file(DINO_CONFIG)
    if eager:
        cfg._attn_implementation = "eager"
    return Dinov2Model(cfg)


class DinoSeg(nn.Module):
    def __init__(self, decoder="sedang"):
        super().__init__()
        self.backbone = dinov2_backbone()
        if decoder == "kecil":
            self.decoder = nn.Conv2d(384, 1, 1)
        else:
            self.decoder = nn.Sequential(
                nn.Conv2d(384, 256, 3, padding=1), nn.BatchNorm2d(256), nn.ReLU(inplace=True), nn.Conv2d(256, 1, 1)
            )

    def forward(self, x):
        x = F.interpolate(x, size=(DINO_SIZE, DINO_SIZE), mode="bilinear", align_corners=False)
        tokens = self.backbone(pixel_values=x).last_hidden_state[:, 1:]
        g = DINO_SIZE // 14
        y = self.decoder(tokens.transpose(1, 2).reshape(x.shape[0], 384, g, g))
        y = F.interpolate(y, size=(DINO_SIZE, DINO_SIZE), mode="bilinear", align_corners=False)
        return F.interpolate(y, size=(IMG_SIZE, IMG_SIZE), mode="bilinear", align_corners=False)


class FloodPredictor:
    def __init__(self, spec_path=HERE / "app_spec.json", device=None):
        self.spec = json.loads(Path(spec_path).read_text())
        self.device = device or ("cuda" if torch.cuda.is_available() else "cpu")
        ck = torch.load(HERE / self.spec["checkpoint"], map_location="cpu", weights_only=False)
        if self.spec["model"] == "dinov2-s":
            self.net = DinoSeg(ck["hp"].get("decoder", "sedang"))
        else:
            import segmentation_models_pytorch as smp
            self.net = smp.Unet("resnet18", encoder_weights=None, in_channels=3, classes=1)
        self.net.load_state_dict(ck["model"])
        self.net.to(self.device).eval()
        self.attn_model = None

    @torch.no_grad()
    def predict(self, img_rgb, with_attention=True):
        H, W = img_rgb.shape[:2]
        small = resize_long(img_rgb)
        lb, (y0, x0, h, w) = letterbox(small)
        x = normalize(lb)[None].to(self.device)
        p = torch.sigmoid(self.net(x).float())[0, 0].cpu().numpy()
        p = p[y0:y0 + h, x0:x0 + w]
        mask = p >= self.spec["threshold"]
        q = np.clip(p, 1e-7, 1 - 1e-7)
        brightness = float(cv2.cvtColor(small, cv2.COLOR_RGB2HSV)[..., 2].mean())
        dark = brightness < self.spec["dark_threshold"]
        warning = ""
        if dark:
            warning = f"{self.spec['warning_night']} (IoU uji malam {self.spec['iou_night']:.2f} vs siang {self.spec['iou_day']:.2f})"
        out = {
            "mask": cv2.resize(mask.astype(np.uint8), (W, H), interpolation=cv2.INTER_NEAREST).astype(bool),
            "probability": cv2.resize(p, (W, H), interpolation=cv2.INTER_LINEAR),
            "flood_percent": float(mask.mean() * 100),
            "confidence": float(np.maximum(p, 1 - p).mean()),
            "uncertainty_map": cv2.resize(-(q * np.log(q) + (1 - q) * np.log(1 - q)), (W, H), interpolation=cv2.INTER_LINEAR),
            "brightness": brightness,
            "is_dark": dark,
            "warning": warning,
        }
        if with_attention and self.spec["model"] == "dinov2-s":
            out["attention_map"] = self.attention(x, (y0, x0, h, w), (W, H))
        return out

    @torch.no_grad()
    def attention(self, x, box, size):
        if self.attn_model is None:
            self.attn_model = dinov2_backbone(eager=True)
            self.attn_model.load_state_dict(self.net.backbone.state_dict())
            self.attn_model.to(self.device).eval()
        g = DINO_SIZE // 14
        xi = F.interpolate(x, size=(DINO_SIZE, DINO_SIZE), mode="bilinear", align_corners=False)
        att = self.attn_model(pixel_values=xi, output_attentions=True).attentions[-1][0, :, 0, 1:]
        a = cv2.resize(att.mean(0).reshape(g, g).cpu().numpy(), (IMG_SIZE, IMG_SIZE), interpolation=cv2.INTER_LINEAR)
        y0, x0, h, w = box
        a = a[y0:y0 + h, x0:x0 + w]
        a = (a - a.min()) / (a.max() - a.min() + 1e-8)
        return cv2.resize(a, size, interpolation=cv2.INTER_LINEAR)


def read_rgb(path):
    return cv2.cvtColor(cv2.imread(str(path), cv2.IMREAD_COLOR), cv2.COLOR_BGR2RGB)


def summary(out):
    return {k: out[k] for k in ["flood_percent", "confidence", "brightness", "is_dark", "warning"]}


def cek(model):
    spec = HERE / ("app_spec.json" if model == "m4" else "app_spec_m2.json")
    fp = FloodPredictor(spec)
    exp_dir = HERE / "contoh" / f"expected_{model}"
    expected = json.loads((exp_dir / "expected.json").read_text())
    ok = True
    for name, e in expected.items():
        out = fp.predict(read_rgb(HERE / "contoh" / "input" / name), with_attention=False)
        ref = cv2.imread(str(exp_dir / (Path(name).stem + "_mask.png")), cv2.IMREAD_GRAYSCALE) > 0
        d = abs(out["flood_percent"] - e["flood_percent"])
        agree = float((out["mask"] == ref).mean() * 100)
        good = d <= 0.5 and out["is_dark"] == e["is_dark"]
        ok &= good
        print(f"{name}: genangan {out['flood_percent']:.2f}% (harapan {e['flood_percent']:.2f}%, selisih {d:.2f}), "
              f"mask sama {agree:.2f}%, gelap {out['is_dark']}  {'OK' if good else 'BEDA'}")
    print("SEMUA OK" if ok else "ADA YANG BEDA, cek preprocessing")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("gambar", nargs="?")
    ap.add_argument("--model", choices=["m4", "m2"], default="m4")
    ap.add_argument("--mask", help="simpan mask PNG ke path ini")
    ap.add_argument("--cek", action="store_true", help="bandingkan dengan contoh/expected_*")
    a = ap.parse_args()
    if a.cek:
        cek(a.model)
    elif a.gambar:
        fp = FloodPredictor(HERE / ("app_spec.json" if a.model == "m4" else "app_spec_m2.json"))
        out = fp.predict(read_rgb(a.gambar), with_attention=False)
        print(json.dumps(summary(out), indent=1, ensure_ascii=False))
        if a.mask:
            cv2.imwrite(a.mask, out["mask"].astype(np.uint8) * 255)
    else:
        ap.print_help()
