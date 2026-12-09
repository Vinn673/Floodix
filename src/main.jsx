import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet';
import { createDemoResult, demoMode, predictFlood } from './predict.js';
import samplePhoto from './assets/contoh-genangan.webp';
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import '@fontsource-variable/dm-sans';
import 'leaflet/dist/leaflet.css';
import './style.css';

const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const maxPhotoBytes = 10_000_000;

const exampleLocations = [
  { id: 'A', position: [-4.013, 119.638], percentage: 35 },
  { id: 'B', position: [-4.022, 119.64], percentage: 22 },
  { id: 'C', position: [-4.007, 119.628], percentage: 54 },
];

function DemoMap() {
  const [selected, setSelected] = useState(exampleLocations[0]);

  return (
    <section className="map-page" aria-labelledby="map-title">
      <div className="map-intro">
        <h1 id="map-title">Pantau genangan.</h1>
        <p>Pilih titik contoh di Parepare untuk melihat hasil simulasi.</p>
      </div>
      <div className="map-layout">
        <div>
          <div className="point-controls" aria-label="Pilih titik contoh" role="group">
            {exampleLocations.map((location) => (
              <button key={location.id} type="button" aria-pressed={selected.id === location.id} onClick={() => setSelected(location)}>Titik {location.id}</button>
            ))}
          </div>
          <div className="map-frame">
            <MapContainer center={exampleLocations[0].position} zoom={13} scrollWheelZoom={false}>
              <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
              {exampleLocations.map((location) => (
                <CircleMarker key={location.id} center={location.position} radius={selected.id === location.id ? 12 : 8} pathOptions={{ color: '#17655c', fillOpacity: 0.85 }} eventHandlers={{ click: () => setSelected(location) }}>
                  <Popup>Titik {location.id} · Lokasi demo</Popup>
                </CircleMarker>
              ))}
            </MapContainer>
          </div>
        </div>
        <DemoLocationDetail key={selected.id} location={selected} />
      </div>
    </section>
  );
}

function DemoLocationDetail({ location }) {
  const [overlay, setOverlay] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    createDemoResult(samplePhoto, location.percentage)
      .then((result) => { if (current) setOverlay(result.overlay_data_url); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [location.percentage]);

  return (
    <aside className="panel map-detail" aria-labelledby="point-title">
      <p className="mode">Data demo</p>
      <h2 id="point-title">Titik contoh {location.id}</h2>
      <div className="result-summary"><p><strong>{location.percentage}%</strong> area contoh pada gambar</p></div>
      <div className="photos comparison">
        <figure><img src={samplePhoto} alt="Ilustrasi jalan tergenang" /><figcaption>Foto ilustrasi</figcaption></figure>
        <figure>
          {overlay && <img src={overlay} alt="Contoh sorotan genangan pada foto" />}
          {!overlay && <p className="muted" role="status">{failed ? 'Overlay gagal dimuat.' : 'Memuat overlay…'}</p>}
          <figcaption>Overlay simulasi</figcaption>
        </figure>
      </div>
      <p className="muted map-note">Semua titik memakai foto ilustrasi yang sama. Lokasi dan persentase adalah data contoh.</p>
    </aside>
  );
}

function App() {
  const [view, setView] = useState('analysis');
  const [photo, setPhoto] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [dragging, setDragging] = useState(false);
  const input = useRef(null);
  const busy = loading || loadingSample;

  useEffect(() => {
    if (photo) return () => URL.revokeObjectURL(photo.url);
  }, [photo]);

  function setPhotoFile(file, isSample = false) {
    if (!file) return;
    setError('');
    setResult(null);
    if (!imageTypes.includes(file.type) || file.size > maxPhotoBytes) {
      setPhoto(null);
      setError('Pilih foto JPEG, PNG, atau WebP dengan ukuran maksimal 10 MB.');
      return;
    }

    setPhoto({ file, isSample, url: URL.createObjectURL(file) });
  }

  async function loadSample() {
    if (busy) return;
    setLoadingSample(true);
    setError('');
    try {
      const response = await fetch(samplePhoto);
      if (!response.ok) throw new Error('Gagal memuat foto contoh.');
      const blob = await response.blob();
      setPhotoFile(new File([blob], 'contoh-genangan.webp', { type: blob.type }), true);
    } catch {
      setError('Foto contoh belum bisa dimuat. Coba lagi atau unggah foto sendiri.');
    } finally {
      setLoadingSample(false);
    }
  }

  async function analyze(event) {
    event.preventDefault();
    if (!photo || busy) return;

    setLoading(true);
    setError('');
    setResult(null);
    try {
      setResult(await predictFlood(photo));
    } catch (cause) {
      setError(cause.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <a className="skip-link" href="#main-content">Lewati ke konten</a>
      <header className="site-header">
        <div className="header-content">
          <button type="button" className="brand" onClick={() => setView('analysis')}>
            <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
            Floodix
          </button>
          <nav aria-label="Navigasi utama">
            <button type="button" aria-current={view === 'analysis' ? 'page' : undefined} onClick={() => setView('analysis')}>Analisis foto</button>
            <button type="button" aria-current={view === 'map' ? 'page' : undefined} onClick={() => setView('map')}>Peta demo</button>
          </nav>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        {view === 'map' ? <DemoMap /> : (
          <>
            <section className="hero" aria-labelledby="page-title">
              <div className="hero-copy">
                <h1 id="page-title">Kenali genangan <em>dari satu foto.</em></h1>
                <p>Unggah foto untuk melihat area genangan yang disorot dan persentasenya pada gambar.</p>
                <a className="primary hero-action" href="#analisis">Mulai analisis</a>
              </div>
              <figure className="hero-photo">
                <img src={samplePhoto} width="1200" height="800" alt="Ilustrasi genangan di jalan permukiman setelah hujan" />
                <figcaption>Foto ilustrasi dibuat dengan AI</figcaption>
              </figure>
            </section>

            <section className="analysis" id="analisis" aria-labelledby="analysis-title" tabIndex={-1}>
              <div className="analysis-heading">
                <h2 id="analysis-title">Analisis foto</h2>
                {demoMode && <p className="mode">Mode simulasi</p>}
              </div>
              <div className="workspace">
                <form className="panel upload" onSubmit={analyze}>
                  <div className="panel-heading">
                    <h3>Unggah foto</h3>
                  </div>
                  <div
                    className={`dropzone${dragging ? ' dragging' : ''}`}
                    onDragOver={(event) => {
                      event.preventDefault();
                      if (!busy) setDragging(true);
                    }}
                    onDragLeave={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      setDragging(false);
                      if (!busy) setPhotoFile(event.dataTransfer.files[0]);
                    }}
                  >
                    {photo ? <img className="thumbnail" src={photo.url} alt="" /> : <span className="upload-symbol" aria-hidden="true"><i /></span>}
                    <p className="drop-title">{photo ? photo.file.name : 'Tarik foto ke sini'}</p>
                    <p className="muted" id="photo-hint">JPG, PNG, atau WebP · Maks. 10 MB</p>
                    <input
                      ref={input}
                      type="file"
                      hidden
                      accept={imageTypes.join(',')}
                      disabled={busy}
                      onChange={(event) => {
                        setPhotoFile(event.target.files[0]);
                        event.target.value = '';
                      }}
                    />
                    <button className="secondary" type="button" disabled={busy} aria-describedby="photo-hint" onClick={() => input.current?.click()}>{photo ? 'Ganti foto' : 'Pilih foto'}</button>
                  </div>
                  {error && <p className="error" role="alert">{error}</p>}
                  <div className="upload-actions">
                    <button type="submit" className="primary" disabled={!photo || busy}>{loading && <span className="spinner" aria-hidden="true" />}{loading ? 'Sedang menganalisis…' : 'Analisis foto'}</button>
                    <button className="sample-button" type="button" disabled={busy} onClick={loadSample}>{loadingSample ? 'Memuat foto…' : 'Coba foto contoh'}</button>
                  </div>
                </form>

                <section className="panel results" aria-labelledby="result-heading" aria-busy={loading}>
                  <div className="panel-heading">
                    <h3 id="result-heading">{result && demoMode ? 'Hasil simulasi' : 'Hasil analisis'}</h3>
                    {loading && <p className="muted" role="status">Sedang menganalisis foto…</p>}
                  </div>
                  {result && (
                    <div className="result-summary" role="status">
                      <p><strong>{new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(result.flood_percentage)}%</strong> {demoMode ? 'area contoh pada gambar' : 'piksel pada gambar terdeteksi tergenang'}</p>
                      {result.is_low_light && <p className="caution">Foto gelap. Periksa hasil dengan hati-hati.</p>}
                    </div>
                  )}
                  {photo ? (
                    <div className={`photos${result ? ' comparison' : ''}`}>
                      <figure>
                        <img src={photo.url} alt={photo.isSample ? 'Foto ilustrasi jalan permukiman yang tergenang' : 'Foto genangan yang dipilih'} />
                        <figcaption>{photo.isSample ? 'Foto contoh · dibuat dengan AI' : 'Foto asli'}</figcaption>
                      </figure>
                      {result && (
                        <figure>
                          <img src={result.overlay_data_url} alt={demoMode ? 'Contoh sorotan pada foto' : 'Foto dengan area genangan disorot'} />
                          <figcaption>{demoMode ? 'Overlay simulasi' : 'Overlay genangan'}</figcaption>
                        </figure>
                      )}
                    </div>
                  ) : (
                    <div className="empty-result">
                      <span className="preview-symbol" aria-hidden="true"><i /></span>
                      <p>Belum ada hasil</p>
                      <span>Unggah dan analisis foto untuk melihat overlay genangan di sini.</span>
                    </div>
                  )}
                </section>
              </div>
            </section>
          </>
        )}
      </main>
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
