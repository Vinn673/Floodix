async function reportRequest(options) {
  const response = await fetch('/api/reports', options);
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(typeof payload?.detail === 'string' ? payload.detail : 'Laporan genangan belum bisa diakses.');
  }
  return payload;
}

function isReport(report) {
  return typeof report?.id === 'string' && report.id.length > 0 &&
    Number.isFinite(report.latitude) && Math.abs(report.latitude) <= 90 &&
    Number.isFinite(report.longitude) && Math.abs(report.longitude) <= 180 &&
    Number.isFinite(report.flood_percentage) && report.flood_percentage > 0 && report.flood_percentage <= 100 &&
    typeof report.photo_url === 'string' && report.photo_url.length > 0 &&
    typeof report.overlay_url === 'string' && report.overlay_url.length > 0;
}

export async function listReports(signal) {
  const reports = await reportRequest({ signal, cache: 'no-store' });
  if (!Array.isArray(reports) || !reports.every(isReport)) {
    throw new Error('Format daftar laporan dari backend tidak sesuai.');
  }
  return reports;
}

export async function saveReport(analysisId, [latitude, longitude]) {
  const report = await reportRequest({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ analysis_id: analysisId, latitude, longitude }),
  });
  if (!isReport(report)) throw new Error('Format laporan dari backend tidak sesuai.');
  return report;
}
