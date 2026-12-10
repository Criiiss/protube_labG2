import { useEffect, useState } from 'react';
import './analytics.css';
import { getChannelAnalytics, getVideoAnalytics } from './analyticsApi';
import type { ChannelReport, Slice, Totals, VideoReport } from './analyticsApi';
import { BarList, ColumnChart, LineChart } from './charts';
import { formatDuration, formatNumber } from './format';

type PeriodKey = '7' | '28' | '90' | '365' | 'all' | 'custom';
type Tab = 'overview' | 'audience' | 'traffic' | 'realtime';
type Metric = 'views' | 'watch' | 'subs';

const PERIODS: [PeriodKey, string][] = [
  ['7', 'Últimos 7 días'],
  ['28', 'Últimos 28 días'],
  ['90', 'Últimos 90 días'],
  ['365', 'Último año'],
  ['all', 'Todo'],
  ['custom', 'Personalizado'],
];
const SOURCES: Record<string, string> = {
  home: 'Inicio',
  search: 'Buscador',
  external: 'Enlaces externos',
  subscriptions: 'Suscripciones',
  recommended: 'Recomendados',
  playlists: 'Playlists',
  channel: 'Página del canal',
  direct: 'Directo o desconocido',
  other: 'Otras páginas',
};
const DEVICES: Record<string, string> = { mobile: 'Móvil', desktop: 'Escritorio', tablet: 'Tablet' };
const VIEWERS: Record<string, string> = { new: 'Nuevos', returning: 'Recurrentes' };

const isoDay = (date: Date) => date.toISOString().slice(0, 10);
const minusDays = (day: string, days: number) => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return isoDay(date);
};
const shortDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

function displayName(type: 'region' | 'language', code: string) {
  if (code === 'unknown') return 'Desconocido';
  try {
    return new Intl.DisplayNames(['es'], { type }).of(code) ?? code;
  } catch {
    return code;
  }
}

// null if the custom dates are missing, {} for "Todo"
function range(period: PeriodKey, from: string, to: string): { from?: string; to?: string } | null {
  if (period === 'all') return {};
  if (period === 'custom') return from && to && from <= to ? { from, to } : null;
  const end = isoDay(new Date());
  return { from: minusDays(end, Number(period) - 1), to: end };
}

const csvCell = (value: string | number) => {
  const text = String(value);
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text; // so excel doesn't run titles like =...
  return `"${safe.replace(/"/g, '""')}"`;
};

function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = '﻿' + rows.map((row) => row.map(csvCell).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function Delta({ now, before }: { now: number; before?: number }) {
  if (before === undefined) return null;
  if (before === 0)
    return <small className="analytics-delta">{now > 0 ? 'Sin datos el periodo anterior' : 'Igual que antes'}</small>;
  const change = ((now - before) / Math.abs(before)) * 100;
  return (
    <small className={`analytics-delta ${change >= 0 ? 'analytics-delta--up' : 'analytics-delta--down'}`}>
      {change >= 0 ? '▲' : '▼'} {formatNumber(Math.abs(change))} % vs periodo anterior
    </small>
  );
}

interface Tile {
  label: string;
  text: string;
  value?: number;
  before?: number;
  hint?: string;
}

function Tiles({ tiles }: { tiles: Tile[] }) {
  return (
    <div className="analytics-tiles">
      {tiles.map((tile) => (
        <article key={tile.label} className="analytics-tile">
          <span>{tile.label}</span>
          <strong>{tile.text}</strong>
          {tile.value !== undefined && <Delta now={tile.value} before={tile.before} />}
          {tile.hint && <small className="analytics-muted">{tile.hint}</small>}
        </article>
      ))}
    </div>
  );
}

const hours = (seconds: number) => `${formatNumber(seconds / 3600)} h`;
const views = (slice: Slice) => `${formatNumber(slice.views)} vistas`;

function summaryTiles(now: Totals, before: Totals | null): Tile[] {
  return [
    { label: 'Vistas', text: formatNumber(now.views), value: now.views, before: before?.views },
    { label: 'Tiempo de visualización', text: hours(now.watchSec), value: now.watchSec, before: before?.watchSec },
    {
      label: 'Suscriptores',
      text: `+${formatNumber(now.subsGained)} / −${formatNumber(now.subsLost)}`,
      value: now.subsGained - now.subsLost,
      before: before ? before.subsGained - before.subsLost : undefined,
    },
    { label: 'Me gusta', text: formatNumber(now.likes), value: now.likes, before: before?.likes },
    { label: 'Comentarios', text: formatNumber(now.comments), value: now.comments, before: before?.comments },
  ];
}

function Audience({ audience }: { audience: Record<string, Slice[]> }) {
  const list = (key: string, label: (value: string) => string) =>
    (audience[key] ?? []).map((slice) => ({ label: label(slice.value), value: slice.views, text: views(slice) }));
  return (
    <div className="analytics-columns">
      <section>
        <h3>Países</h3>
        <BarList items={list('country', (code) => displayName('region', code))} empty="Aún no hay datos de países." />
      </section>
      <section>
        <h3>Edad</h3>
        <BarList
          items={list('age', (age) => (age === 'unknown' ? 'Sin datos (invitados)' : `${age} años`))}
          empty="Aún no hay datos de edad."
        />
        <p className="analytics-muted">
          Solo de usuarios registrados (fecha de nacimiento). ProTube no recoge el género.
        </p>
      </section>
      <section>
        <h3>Idioma</h3>
        <BarList
          items={list('language', (code) => displayName('language', code))}
          empty="Aún no hay datos de idioma."
        />
      </section>
      <section>
        <h3>Dispositivos</h3>
        <BarList
          items={list('device', (device) => DEVICES[device] ?? 'Desconocido')}
          empty="Aún no hay datos de dispositivos."
        />
      </section>
      <section>
        <h3>Espectadores nuevos y recurrentes</h3>
        <BarList items={list('viewer', (viewer) => VIEWERS[viewer] ?? viewer)} empty="Aún no hay espectadores." />
      </section>
    </div>
  );
}

function Traffic({ audience }: { audience: Record<string, Slice[]> }) {
  const found = new Map((audience.source ?? []).map((slice) => [slice.value, slice]));
  const sources = Object.keys(SOURCES)
    .map((key) => ({ key, slice: found.get(key) ?? { value: key, views: 0, watchSec: 0 } }))
    .filter(({ key, slice }) => slice.views > 0 || slice.watchSec > 0 || !['channel', 'direct', 'other'].includes(key))
    .sort((a, b) => b.slice.views - a.slice.views);
  return (
    <div className="analytics-columns">
      <section>
        <h3>Origen del tráfico</h3>
        <BarList
          items={sources.map(({ key, slice }) => ({ label: SOURCES[key], value: slice.views, text: views(slice) }))}
          empty="Aún no hay datos."
        />
      </section>
      <section>
        <h3>Búsquedas con las que te encuentran</h3>
        <BarList
          items={(audience.query ?? []).map((slice) => ({
            label: `«${slice.value}»`,
            value: slice.views,
            text: views(slice),
          }))}
          empty="Nadie ha llegado todavía desde el buscador."
        />
      </section>
    </div>
  );
}

function Realtime({ report }: { report: ChannelReport | VideoReport }) {
  const total = report.realtime.reduce((sum, hour) => sum + hour.views, 0);
  return (
    <section>
      <h3>Últimas 48 horas · {formatNumber(total)} vistas</h3>
      <ColumnChart
        title="Vistas por hora en las últimas 48 horas"
        points={report.realtime.map((hour) => {
          const date = new Date(hour.hour);
          return {
            label: `${date.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' })} ${String(date.getHours()).padStart(2, '0')}:00`,
            value: hour.views,
            text: `${formatNumber(hour.views)} vistas`,
          };
        })}
      />
      <p className="analytics-muted">
        Las vistas aparecen en cuanto se cuentan; el resto de informes se actualiza cada pocos minutos.
      </p>
    </section>
  );
}

export function AnalyticsPage({ initialVideo }: { initialVideo?: string | null }) {
  const [period, setPeriod] = useState<PeriodKey>('28');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [videoId, setVideoId] = useState<number | null>(
    initialVideo && /^\d+$/.test(initialVideo) ? Number(initialVideo) : null
  );
  const [tab, setTab] = useState<Tab>('overview');
  const [metric, setMetric] = useState<Metric>('views');
  const [channel, setChannel] = useState<ChannelReport | null>(null);
  const [video, setVideo] = useState<VideoReport | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const selected = range(period, customFrom, customTo);
  const rangeKey = selected ? `${selected.from ?? ''}:${selected.to ?? ''}` : null;

  useEffect(() => {
    if (rangeKey === null) return;
    const [from, to] = rangeKey.split(':').map((value) => value || undefined);
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([getChannelAnalytics(from, to), videoId === null ? null : getVideoAnalytics(videoId, from, to)])
      .then(([channelReport, videoReport]) => {
        if (!active) return;
        setChannel(channelReport);
        setVideo(videoReport);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'No se pudieron cargar las analíticas.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [rangeKey, videoId]);

  const report = videoId === null ? channel : video;

  const exportCsv = () => {
    if (!report) return;
    const title = video && videoId !== null ? video.video.title : 'Canal';
    const s = report.summary;
    const rows: (string | number)[][] = [
      ['Analíticas', title],
      ['Desde', report.period.from, 'Hasta', report.period.to],
      [],
      [
        'Vistas',
        'Horas vistas',
        'Impresiones',
        'Clics',
        'Me gusta',
        'Comentarios',
        'Compartidos',
        'Suscriptores ganados',
        'Suscriptores perdidos',
      ],
      [
        s.views,
        (s.watchSec / 3600).toFixed(2),
        s.impressions,
        s.clicks,
        s.likes,
        s.comments,
        s.shares,
        s.subsGained,
        s.subsLost,
      ],
      [],
      ['Fecha', 'Vistas', 'Horas vistas', 'Me gusta', 'Comentarios', 'Suscriptores ganados', 'Suscriptores perdidos'],
      ...report.daily.map((d) => [
        d.day,
        d.views,
        (d.watchSec / 3600).toFixed(2),
        d.likes,
        d.comments,
        d.subsGained,
        d.subsLost,
      ]),
    ];
    if (videoId === null && channel)
      rows.push(
        [],
        ['Vídeo', 'Vistas', 'Horas vistas'],
        ...channel.topVideos.map((v) => [v.title, v.views, (v.watchSec / 3600).toFixed(2)])
      );
    if (video && videoId !== null)
      rows.push(
        [],
        ['Segundo', '% de espectadores'],
        ...video.retention.map((p) => [Math.round(p.second), p.percent.toFixed(1)])
      );
    downloadCsv(`analiticas-${videoId ?? 'canal'}-${report.period.from}-${report.period.to}.csv`, rows);
  };

  const chartPoints = (report?.daily ?? []).map((day) => {
    const value =
      metric === 'views' ? day.views : metric === 'watch' ? day.watchSec / 3600 : day.subsGained - day.subsLost;
    return {
      label: shortDay(day.day),
      value: Math.max(value, 0),
      text:
        metric === 'views'
          ? `${formatNumber(value)} vistas`
          : metric === 'watch'
            ? hours(day.watchSec)
            : `${value} suscriptores netos`,
    };
  });

  return (
    <section className="analytics-page" aria-labelledby="analytics-title">
      <div className="profile-content-heading">
        <p className="profile-eyebrow">Rendimiento del canal</p>
        <h2 id="analytics-title">Analíticas</h2>
      </div>

      <div className="analytics-toolbar">
        <label>
          Periodo
          <select value={period} onChange={(event) => setPeriod(event.target.value as PeriodKey)}>
            {PERIODS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {period === 'custom' && (
          <>
            <label>
              Desde
              <input
                type="date"
                value={customFrom}
                max={customTo || undefined}
                onChange={(e) => setCustomFrom(e.target.value)}
              />
            </label>
            <label>
              Hasta
              <input
                type="date"
                value={customTo}
                min={customFrom || undefined}
                onChange={(e) => setCustomTo(e.target.value)}
              />
            </label>
          </>
        )}
        <label>
          Vídeo
          <select
            value={videoId ?? ''}
            onChange={(event) => setVideoId(event.target.value ? Number(event.target.value) : null)}
          >
            <option value="">Todo el canal</option>
            {channel?.videos.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="analytics-button" onClick={exportCsv} disabled={!report || loading}>
          Exportar CSV
        </button>
      </div>

      {period === 'custom' && !selected && <p className="analytics-muted">Elige las dos fechas del periodo.</p>}
      {error && (
        <p className="profile-form-error" role="alert">
          {error}
        </p>
      )}
      {loading && !report && <p role="status">Cargando analíticas…</p>}

      {channel && !channel.videos.length ? (
        <div className="profile-empty-content">
          <span className="profile-empty-icon" aria-hidden="true">
            ◌
          </span>
          <h3>Todavía no has subido vídeos</h3>
          <p>Cuando publiques tu primer vídeo verás aquí cuántas personas lo ven y de dónde llegan.</p>
          <a className="analytics-button" href="#/studio">
            Subir un vídeo en Studio
          </a>
        </div>
      ) : (
        report && (
          <>
            <p className="analytics-muted">
              Del {report.period.from} al {report.period.to}
              {report.previousPeriod
                ? ` (comparado con el ${report.previousPeriod.from} al ${report.previousPeriod.to})`
                : ' (sin periodo anterior para comparar)'}
            </p>

            <div className="profile-video-tabs" role="tablist" aria-label="Secciones de analíticas">
              {(
                [
                  ['overview', 'Resumen'],
                  ['audience', 'Audiencia'],
                  ['traffic', 'Origen del tráfico'],
                  ['realtime', 'Tiempo real'],
                ] as [Tab, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  className={`profile-video-tab${tab === key ? ' profile-video-tab--active' : ''}`}
                  onClick={() => setTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === 'overview' && (
              <>
                {video && videoId !== null ? (
                  <Tiles
                    tiles={[
                      ...summaryTiles(video.summary, video.previous).slice(0, 2),
                      { label: 'Duración media vista', text: formatDuration(video.avgViewSec) },
                      { label: 'Porcentaje medio visto', text: `${formatNumber(video.avgPercent)} %` },
                      {
                        label: 'Me gusta',
                        text: formatNumber(video.summary.likes),
                        value: video.summary.likes,
                        before: video.previous?.likes,
                      },
                      { label: 'No me gusta', text: '-', hint: 'ProTube no tiene botón de «no me gusta».' },
                      {
                        label: 'Comentarios',
                        text: formatNumber(video.summary.comments),
                        value: video.summary.comments,
                        before: video.previous?.comments,
                      },
                      {
                        label: 'Compartidos',
                        text: formatNumber(video.summary.shares),
                        value: video.summary.shares,
                        before: video.previous?.shares,
                      },
                      {
                        label: 'Suscriptores ganados',
                        text: formatNumber(video.summary.subsGained),
                        value: video.summary.subsGained,
                        before: video.previous?.subsGained,
                      },
                      {
                        label: 'Clics en la miniatura',
                        text: video.summary.impressions
                          ? `${formatNumber((100 * video.summary.clicks) / video.summary.impressions)} %`
                          : '-',
                        hint: `${formatNumber(video.summary.clicks)} clics de ${formatNumber(video.summary.impressions)} impresiones`,
                      },
                    ]}
                  />
                ) : (
                  <Tiles tiles={summaryTiles(report.summary, report.previous)} />
                )}

                <section className="analytics-card">
                  <div className="analytics-card-heading">
                    <h3>Evolución</h3>
                    <select
                      aria-label="Métrica de la gráfica"
                      value={metric}
                      onChange={(e) => setMetric(e.target.value as Metric)}
                    >
                      <option value="views">Vistas</option>
                      <option value="watch">Tiempo de visualización</option>
                      <option value="subs">Crecimiento de suscriptores</option>
                    </select>
                  </div>
                  <LineChart points={chartPoints} title="Evolución por fecha" />
                </section>

                {video && videoId !== null ? (
                  <>
                    <section className="analytics-card">
                      <h3>Retención de audiencia</h3>
                      <LineChart
                        title="Porcentaje de espectadores que siguen viendo en cada momento del vídeo"
                        max={100}
                        points={video.retention.map((point) => ({
                          label: formatDuration(point.second),
                          value: point.percent,
                          text: `${formatNumber(point.percent)} % siguen viendo`,
                        }))}
                      />
                    </section>
                    <section className="analytics-card">
                      <h3>Comparado con la media de tus vídeos</h3>
                      <table className="analytics-table">
                        <thead>
                          <tr>
                            <th scope="col">Métrica</th>
                            <th scope="col">Este vídeo</th>
                            <th scope="col">Media del canal</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <th scope="row">Vistas</th>
                            <td>{formatNumber(video.summary.views)}</td>
                            <td>{formatNumber(video.channel.viewsPerVideo)}</td>
                          </tr>
                          <tr>
                            <th scope="row">Duración media vista</th>
                            <td>{formatDuration(video.avgViewSec)}</td>
                            <td>{formatDuration(video.channel.avgViewSec)}</td>
                          </tr>
                          <tr>
                            <th scope="row">Porcentaje medio visto</th>
                            <td>{formatNumber(video.avgPercent)} %</td>
                            <td>{formatNumber(video.channel.avgPercent)} %</td>
                          </tr>
                          <tr>
                            <th scope="row">Clics en la miniatura</th>
                            <td>
                              {video.summary.impressions
                                ? `${formatNumber((100 * video.summary.clicks) / video.summary.impressions)} %`
                                : '-'}
                            </td>
                            <td>{formatNumber(video.channel.ctr)} %</td>
                          </tr>
                        </tbody>
                      </table>
                    </section>
                  </>
                ) : (
                  channel && (
                    <section className="analytics-card">
                      <h3>Vídeos más vistos del periodo</h3>
                      {channel.topVideos.length ? (
                        <ol className="analytics-top">
                          {channel.topVideos.map((item) => (
                            <li key={item.id}>
                              <button type="button" className="text-button" onClick={() => setVideoId(item.id)}>
                                {item.title}
                              </button>
                              <span>
                                {formatNumber(item.views)} vistas · {hours(item.watchSec)}
                              </span>
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <p className="analytics-muted">Ningún vídeo ha tenido vistas en este periodo.</p>
                      )}
                    </section>
                  )
                )}
              </>
            )}
            {tab === 'audience' && <Audience audience={report.audience} />}
            {tab === 'traffic' && <Traffic audience={report.audience} />}
            {tab === 'realtime' && <Realtime report={report} />}
          </>
        )
      )}
    </section>
  );
}
