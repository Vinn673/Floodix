import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { createDemoResult, demoMode, predictFlood } from './predict.js';
import { listReports, saveReport } from './reports.js';
import { campus, findLocation } from './locations.js';
import samplePhoto from './assets/contoh-genangan.webp';
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import '@fontsource-variable/dm-sans';
import 'leaflet/dist/leaflet.css';
import './style.css';

const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const maxPhotoBytes = 10_000_000;

const exampleLocations = [
  { id: 'A', latitude: -6.201, longitude: 106.779, flood_percentage: 35 },
  { id: 'B', latitude: -6.204, longitude: 106.781, flood_percentage: 22 },
  { id: 'C', latitude: -6.200, longitude: 106.783, flood_percentage: 54 },
].map((location) => ({ ...location, id: `demo-${location.id}`, label: `Titik contoh ${location.id}`, photo_url: samplePhoto, example: true }));

function StreetTiles() {
  return <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxNativeZoom={19} maxZoom={20} />;
}

function SelectMapLocation({ onSelect }) {
  useMapEvents({ click: ({ latlng }) => onSelect([latlng.lat, latlng.wrap().lng]) });
  return null;
}

function LocationPicker({ location, onSelect, disabled }) {
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState(null);
  const [message, setMessage] = useState('');
  const [selectedName, setSelectedName] = useState('');
  const [searchedPoint, setSearchedPoint] = useState(null);
  const [searching, setSearching] = useState(false);
  const searchRequest = useRef(null);

  useEffect(() => () => searchRequest.current?.abort(), []);

  function resetSearch() {
    searchRequest.current?.abort();
    searchRequest.current = null;
    setSearching(false);
    setMatches(null);
    setMessage('');
  }

  function selectPoint(coordinates, name = '') {
    if (disabled) return;
    resetSearch();
    onSelect(coordinates);
    setSelectedName(name);
  }

  function choosePlace(place) {
    setSearchedPoint({ coordinates: place.coordinates, zoom: place.zoom ?? 17 });
    if (place.area) {
      selectPoint(null, place.name);
      setMessage(`Peta diarahkan ke ${place.name}. Ketuk titik kejadian untuk memilih lokasi laporan.`);
    } else {
      selectPoint(place.coordinates, place.name);
    }
  }

  async function search(event) {
    event.preventDefault();
    if (disabled || searching || !query.trim()) return;
    resetSearch();
    const request = new AbortController();
    searchRequest.current = request;
    setSearching(true);
    try {
      const results = await findLocation(query, request.signal);
      if (request.signal.aborted) return;
      if (results[0]?.coordinateInput) {
        choosePlace(results[0]);
      } else if (results.length) {
        setMatches(results);
      } else {
        setMessage('Lokasi tidak ditemukan. Coba nama jalan atau tempat lain di Jakarta, atau ketuk titik di peta.');
      }
    } catch (cause) {
      if (!request.signal.aborted) setMessage(cause.message);
    } finally {
      if (searchRequest.current === request) {
        searchRequest.current = null;
        setSearching(false);
      }
    }
  }

  return (
    <div className="location-picker">
      <h4>Lokasi kejadian</h4>
      <p className="muted">Ketuk titik di peta atau masukkan lokasi. Analisis mulai otomatis setelah foto dan titik siap.</p>
      <form className="location-search" onSubmit={search}>
        <label htmlFor="location-query">Nama lokasi atau koordinat</label>
        <div>
          <input id="location-query" type="text" value={query} disabled={disabled} maxLength={160} placeholder="Mis. Kopi Kenangan atau Jl. Panjang" onChange={(event) => { setQuery(event.target.value); resetSearch(); }} />
          <button className="secondary" type="submit" disabled={disabled || searching || !query.trim()}>{searching ? 'Mencari…' : 'Cari'}</button>
        </div>
      </form>
      {(searching || message) && <p className="muted" role="status">{searching ? 'Mencari lokasi…' : message}</p>}
      {matches && (
        <ul className="location-matches" aria-label="Hasil pencarian lokasi">
          {matches.map((place) => (
            <li key={`${place.name}:${place.coordinates.join(',')}`}>
              <button type="button" disabled={disabled} onClick={() => choosePlace(place)}>
                <strong>{place.name}</strong><span>{place.address}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="muted location-credit">Indeks Jakarta · © <a href="https://www.openstreetmap.org/copyright">kontributor OpenStreetMap</a></p>
      <div className="map-frame">
        <MapContainer center={location ?? campus} zoom={17} scrollWheelZoom={false}>
          <StreetTiles />
          <SelectMapLocation onSelect={selectPoint} />
          {searchedPoint && <FocusMap latitude={searchedPoint.coordinates[0]} longitude={searchedPoint.coordinates[1]} target={searchedPoint} />}
          {location && <CircleMarker center={location} radius={8} pathOptions={{ color: '#17655c', fillOpacity: 0.9 }} />}
        </MapContainer>
      </div>
      <button className="sample-button" type="button" disabled={disabled} onClick={() => choosePlace({ coordinates: campus, name: 'BINUS Anggrek' })}>Pakai lokasi contoh BINUS Anggrek</button>
      <p className="muted" role="status">{location ? `${selectedName || 'Titik terpilih'} · ${location.map((value) => value.toFixed(5)).join(', ')}` : 'Lokasi belum dipilih.'}</p>
    </div>
  );
}

function FocusMap({ latitude, longitude, target }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.setView([latitude, longitude], target.zoom);
    else map.panTo([latitude, longitude]);
  }, [map, latitude, longitude, target]);
  return null;
}

function FloodMap({ reports, selectedId, onSelect, loadError }) {
  const locations = demoMode ? [...reports, ...exampleLocations] : reports;
  const selected = locations.find((location) => location.id === selectedId) ?? locations[0];

  return (
    <section className="map-page" aria-labelledby="map-title">
      <div className="map-intro">
        <h1 id="map-title">Pantau genangan.</h1>
        <p>Pilih pin untuk melihat detail genangan.</p>
      </div>
      <div className="map-layout">
        <div>
          {loadError && <p className="error" role="status">{loadError}</p>}
          <div className="point-controls" aria-label="Pilih titik genangan" role="group">
            {locations.map((location) => (
              <button key={location.id} type="button" aria-pressed={selected?.id === location.id} onClick={() => onSelect(location.id)}>{location.label ?? `Laporan ${location.id}`}</button>
            ))}
          </div>
          <div className="map-frame">
            <MapContainer center={campus} zoom={16} scrollWheelZoom={false}>
              <StreetTiles />
              {selected && <FocusMap latitude={selected.latitude} longitude={selected.longitude} />}
              {locations.map((location) => (
                <CircleMarker key={location.id} center={[location.latitude, location.longitude]} radius={selected?.id === location.id ? 12 : 8} pathOptions={{ color: location.example ? '#667a76' : '#17655c', fillOpacity: 0.85 }} eventHandlers={{ click: () => onSelect(location.id) }}>
                  <Popup>{location.label ?? `Laporan ${location.id}`}</Popup>
                </CircleMarker>
              ))}
            </MapContainer>
          </div>
        </div>
        {selected ? <LocationDetail key={selected.id} location={selected} /> : <aside className="panel map-detail">Belum ada laporan genangan.</aside>}
      </div>
    </section>
  );
}

function LocationDetail({ location }) {
  const [overlay, setOverlay] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!location.example) return;
    let current = true;
    createDemoResult(samplePhoto, location.flood_percentage)
      .then((result) => { if (current) setOverlay(result.overlay_data_url); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [location.example, location.flood_percentage]);

  const overlayUrl = location.overlay_url ?? overlay;

  return (
    <aside className="panel map-detail" aria-labelledby="point-title">
      <p className="mode">{demoMode ? 'Data simulasi' : 'Laporan genangan'}</p>
      <h2 id="point-title">{location.label ?? `Laporan ${location.id}`}</h2>
      <div className="result-summary"><p><strong>{formatPercentage(location.flood_percentage)}%</strong> {demoMode ? 'area contoh pada gambar' : 'piksel terdeteksi tergenang'}</p></div>
      <div className="photos comparison">
        <figure><img src={location.photo_url} alt="Foto pada titik genangan" /><figcaption>{location.example ? 'Foto ilustrasi' : 'Foto laporan'}</figcaption></figure>
        <figure>
          {overlayUrl && <img src={overlayUrl} alt="Sorotan genangan pada foto" />}
          {!overlayUrl && <p className="muted" role="status">{failed ? 'Overlay gagal dimuat.' : 'Memuat overlay…'}</p>}
          <figcaption>{demoMode ? 'Overlay simulasi' : 'Overlay genangan'}</figcaption>
        </figure>
      </div>
      {location.example && <p className="muted map-note">Titik contoh memakai foto ilustrasi yang sama.</p>}
    </aside>
  );
}

function formatPercentage(value) {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(value);
}

function App() {
  const [view, setView] = useState('analysis');
  const [photo, setPhoto] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [location, setLocation] = useState(null);
  const [retry, setRetry] = useState(0);
  const [reports, setReports] = useState([]);
  const [selectedReport, setSelectedReport] = useState(null);
  const [mapError, setMapError] = useState('');
  const [reportError, setReportError] = useState('');
  const [saving, setSaving] = useState(false);
  const [marked, setMarked] = useState(false);
  const input = useRef(null);
  const demoPhotos = useRef([]);
  const busy = loading || loadingSample || saving;
  const hasLocation = Boolean(location);

  useEffect(() => {
    if (photo) return () => URL.revokeObjectURL(photo.url);
  }, [photo]);

  useEffect(() => {
    const urls = demoPhotos.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  useEffect(() => {
    if (!photo || !hasLocation) {
      setLoading(false);
      setResult(null);
      return;
    }
    const request = new AbortController();
    setLoading(true);
    setError('');
    predictFlood(photo, request.signal)
      .then((next) => { if (!request.signal.aborted) setResult(next); })
      .catch((cause) => { if (!request.signal.aborted) setError(cause.message); })
      .finally(() => { if (!request.signal.aborted) setLoading(false); });
    return () => request.abort();
  }, [photo, hasLocation, retry]);

  useEffect(() => {
    if (view !== 'map' || demoMode) return;
    const request = new AbortController();
    let timer;

    async function refreshReports() {
      try {
        const next = await listReports(request.signal);
        if (!request.signal.aborted) {
          setReports(next);
          setMapError('');
        }
      } catch {
        if (!request.signal.aborted) setMapError('Peta belum bisa diperbarui. Mencoba lagi dalam 5 detik.');
      } finally {
        if (!request.signal.aborted) timer = setTimeout(refreshReports, 5000);
      }
    }

    refreshReports();
    return () => {
      request.abort();
      clearTimeout(timer);
    };
  }, [view]);

  function setPhotoFile(file, isSample = false) {
    if (!file) return;
    setError('');
    setResult(null);
    setMarked(false);
    setReportError('');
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

  async function markFlood() {
    if (busy || marked || !location || !(result?.flood_percentage > 0)) return;
    setSaving(true);
    setReportError('');
    try {
      let report;
      if (demoMode) {
        const photoUrl = URL.createObjectURL(photo.file);
        demoPhotos.current.push(photoUrl);
        report = {
          id: `local-${demoPhotos.current.length}`,
          label: `Simulasi ${demoPhotos.current.length}`,
          latitude: location[0],
          longitude: location[1],
          flood_percentage: result.flood_percentage,
          photo_url: photoUrl,
          overlay_url: result.overlay_data_url,
        };
      } else {
        if (typeof result.analysis_id !== 'string' || !result.analysis_id) throw new Error('Hasil dari backend belum memiliki ID analisis untuk menyimpan laporan.');
        report = await saveReport(result.analysis_id, location);
      }
      setReports((previous) => [report, ...previous.filter((entry) => entry.id !== report.id)]);
      setSelectedReport(report.id);
      setMarked(true);
      setView('map');
      window.scrollTo(0, 0);
    } catch (cause) {
      setReportError(cause.message);
    } finally {
      setSaving(false);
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
            <button type="button" aria-current={view === 'map' ? 'page' : undefined} onClick={() => setView('map')}>Peta genangan</button>
          </nav>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        {view === 'map' ? <FloodMap reports={reports} selectedId={selectedReport} onSelect={setSelectedReport} loadError={mapError} /> : (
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
                <section className="panel upload" aria-labelledby="upload-title">
                  <div className="panel-heading">
                    <h3 id="upload-title">Unggah foto dan pilih lokasi</h3>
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
                  <div className="upload-actions">
                    <button className="sample-button" type="button" disabled={busy} onClick={loadSample}>{loadingSample ? 'Memuat foto…' : 'Coba foto contoh'}</button>
                  </div>
                  <LocationPicker location={location} onSelect={setLocation} disabled={saving || marked} />
                </section>

                <section className="panel results" aria-labelledby="result-heading" aria-busy={loading}>
                  <div className="panel-heading">
                    <h3 id="result-heading">{result && demoMode ? 'Hasil simulasi' : 'Hasil analisis'}</h3>
                    {loading && <p className="muted" role="status">Sedang menganalisis foto…</p>}
                  </div>
                  {error && <p className="error" role="alert">{error}</p>}
                  {error && photo && hasLocation && <button className="secondary" type="button" disabled={busy} onClick={() => setRetry((value) => value + 1)}>Coba analisis lagi</button>}
                  {result && (
                    <div className="result-summary" role="status">
                      <p><strong>{formatPercentage(result.flood_percentage)}%</strong> {demoMode ? 'area contoh pada gambar' : 'piksel pada gambar terdeteksi tergenang'}</p>
                      {result.is_low_light && <p className="caution">Foto gelap. Periksa hasil dengan hati-hati.</p>}
                    </div>
                  )}
                  {result?.flood_percentage > 0 && (
                    <div className="mark-actions">
                      <button className="primary" type="button" disabled={busy || marked} onClick={markFlood}>{marked ? 'Sudah ditandai' : saving ? 'Menyimpan…' : 'Tandai genangan'}</button>
                      {demoMode && <p className="muted">Pin simulasi berlaku di tab ini sampai halaman dimuat ulang.</p>}
                      {reportError && <p className="error" role="alert">{reportError}</p>}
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
                      <span>Unggah foto dan pilih lokasi untuk melihat overlay genangan di sini.</span>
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
