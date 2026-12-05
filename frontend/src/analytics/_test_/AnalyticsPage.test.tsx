import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { AnalyticsPage } from '../AnalyticsPage';
import { CookieConsent } from '../CookieConsent';
import { getConsent, setConsent } from '../track';

const totals = (views: number) => ({
  views,
  watchSec: views * 60,
  impressions: 10,
  clicks: 4,
  likes: 3,
  comments: 2,
  shares: 1,
  subsGained: 2,
  subsLost: 1,
});
const day = (date: string, views: number) => ({
  day: date,
  views,
  watchSec: views * 60,
  likes: 0,
  comments: 0,
  subsGained: 1,
  subsLost: 0,
});
const audience = {
  country: [
    { value: 'ES', views: 5, watchSec: 300 },
    { value: 'unknown', views: 1, watchSec: 10 },
  ],
  device: [{ value: 'mobile', views: 4, watchSec: 200 }],
  language: [{ value: 'es', views: 5, watchSec: 300 }],
  source: [{ value: 'search', views: 3, watchSec: 100 }],
  query: [{ value: 'jazz', views: 3, watchSec: 100 }],
  viewer: [{ value: 'returning', views: 2, watchSec: 50 }],
  age: [
    { value: '18-24', views: 2, watchSec: 50 },
    { value: 'unknown', views: 3, watchSec: 50 },
  ],
};
const base = {
  period: { from: '2026-11-08', to: '2026-12-05' },
  previousPeriod: { from: '2026-10-11', to: '2026-11-07' },
  summary: totals(6),
  previous: totals(3),
  daily: [day('2026-12-04', 2), day('2026-12-05', 4)],
  audience,
  realtime: [
    { hour: '2026-12-05T10:00:00Z', views: 1 },
    { hour: '2026-12-05T11:00:00Z', views: 2 },
  ],
};
const channel = {
  ...base,
  videos: [
    { id: 1, title: '=Jazz', durationSec: 100 },
    { id: 2, title: 'Rock', durationSec: null },
  ],
  topVideos: [{ id: 1, title: '=Jazz', views: 6, watchSec: 360 }],
};
const video = {
  ...base,
  previous: null,
  previousPeriod: null,
  video: channel.videos[0],
  retention: [
    { second: 0, percent: 100 },
    { second: 100, percent: 50 },
  ],
  avgViewSec: 65,
  avgPercent: 75,
  channel: { viewsPerVideo: 3, avgViewSec: 60, avgPercent: 60, ctr: 40 },
};

const readBlob = (blob: Blob) =>
  new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob);
  });

const serve = (channelReport: object = channel) =>
  fetchMock.mockResponse(async (request) => JSON.stringify(request.url.includes('/videos/') ? video : channelReport));

describe('AnalyticsPage', () => {
  beforeEach(() => fetchMock.resetMocks());

  it('shows the channel summary compared with the previous period', async () => {
    serve();
    render(<AnalyticsPage />);
    expect(await screen.findByText('Vídeos más vistos del periodo')).toBeInTheDocument();
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/analytics\/channel\?from=\d{4}-\d{2}-\d{2}&to=/);
    const views = screen.getByText('Vistas', { selector: '.analytics-tile > span' }).parentElement!;
    expect(within(views).getByText('6')).toBeInTheDocument();
    expect(within(views).getByText(/▲ 100 % vs periodo anterior/)).toBeInTheDocument();
    expect(screen.getByText('+2 / −1')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Métrica de la gráfica'), { target: { value: 'watch' } });
    fireEvent.change(screen.getByLabelText('Métrica de la gráfica'), { target: { value: 'subs' } });
    expect(screen.getByRole('img', { name: 'Evolución por fecha' })).toBeInTheDocument();
  });

  it('shows audience, traffic and real time', async () => {
    serve();
    render(<AnalyticsPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Audiencia' }));
    expect(screen.getByText('España')).toBeInTheDocument();
    expect(screen.getByText('18-24 años')).toBeInTheDocument();
    expect(screen.getByText('Sin datos (invitados)')).toBeInTheDocument();
    expect(screen.getByText('Móvil')).toBeInTheDocument();
    expect(screen.getByText('Recurrentes')).toBeInTheDocument();
    expect(screen.getByText(/no recoge el género/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Origen del tráfico' }));
    expect(screen.getByText('Buscador')).toBeInTheDocument();
    expect(screen.getByText('Inicio')).toBeInTheDocument();
    expect(screen.getByText('«jazz»')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Tiempo real' }));
    expect(screen.getByText('Últimas 48 horas · 3 vistas')).toBeInTheDocument();
  });

  it('opens one video with retention and the channel average, and exports it', async () => {
    serve();
    const createObjectURL = jest.fn((blob: Blob) => {
      void blob;
      return 'blob:csv';
    });
    Object.assign(URL, { createObjectURL, revokeObjectURL: jest.fn() });
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    render(<AnalyticsPage />);
    fireEvent.click(await screen.findByRole('button', { name: '=Jazz' }));
    expect(await screen.findByText('Retención de audiencia')).toBeInTheDocument();
    expect(screen.getByText('Comparado con la media de tus vídeos')).toBeInTheDocument();
    expect(screen.getAllByText('1:05')).toHaveLength(2); // tile + table
    expect(screen.getAllByText('40 %')).toHaveLength(3); // tile + table x2
    expect(screen.getByText(/sin periodo anterior/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Exportar CSV' }));
    expect(click).toHaveBeenCalled();
    const csv = await readBlob(createObjectURL.mock.calls[0][0]);
    expect(csv).toContain('"\'=Jazz"');
    expect(csv).toContain('"2026-12-05";"4"');
    click.mockRestore();
  });

  it('exports the channel', async () => {
    serve();
    const createObjectURL = jest.fn((blob: Blob) => {
      void blob;
      return 'blob:csv';
    });
    Object.assign(URL, { createObjectURL, revokeObjectURL: jest.fn() });
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    render(<AnalyticsPage />);
    await screen.findByText('Vídeos más vistos del periodo');
    fireEvent.click(screen.getByRole('button', { name: 'Exportar CSV' }));
    expect(click).toHaveBeenCalled();
    expect(await readBlob(createObjectURL.mock.calls[0][0])).toContain('"Vídeo";"Vistas";"Horas vistas"');
    click.mockRestore();
  });

  it('loads a video given in the url', async () => {
    serve();
    render(<AnalyticsPage initialVideo="1" />);
    expect(await screen.findByText('Retención de audiencia')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/analytics/videos/1?'))).toBe(true);
  });

  it('asks for both dates of a custom period and supports all time', async () => {
    serve();
    render(<AnalyticsPage />);
    await screen.findByText('Vídeos más vistos del periodo');
    fireEvent.change(screen.getByLabelText('Periodo'), { target: { value: 'custom' } });
    expect(screen.getByText('Elige las dos fechas del periodo.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-01-01' } });
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-01-31' } });
    await screen.findByText('Vídeos más vistos del periodo');
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('?from=2026-01-01&to=2026-01-31'))).toBe(true);

    fireEvent.change(screen.getByLabelText('Periodo'), { target: { value: 'all' } });
    await screen.findByText('Vídeos más vistos del periodo');
    expect(String(fetchMock.mock.calls[fetchMock.mock.calls.length - 1][0])).toMatch(/\/analytics\/channel$/);
  });

  it('shows an empty state when the channel has no videos', async () => {
    serve({ ...channel, videos: [], topVideos: [], previous: null, previousPeriod: null });
    render(<AnalyticsPage />);
    expect(await screen.findByText('Todavía no has subido vídeos')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Subir un vídeo en Studio' })).toHaveAttribute('href', '#/studio');
  });

  it('shows empty lists when there is no data yet', async () => {
    const empty = {
      videos: channel.videos,
      topVideos: [],
      audience: {},
      daily: [],
      summary: totals(0),
      previous: totals(0),
    };
    serve({ ...channel, ...empty });
    render(<AnalyticsPage />);
    expect(await screen.findByText('Ningún vídeo ha tenido vistas en este periodo.')).toBeInTheDocument();
    expect(screen.getByText('No hay datos en este periodo.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Audiencia' }));
    expect(screen.getByText('Aún no hay datos de países.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Origen del tráfico' }));
    expect(screen.getByText('Nadie ha llegado todavía desde el buscador.')).toBeInTheDocument();
  });

  it('shows the error of the server', async () => {
    fetchMock.mockResponse(JSON.stringify({ message: 'Inicia sesión para continuar.' }), { status: 401 });
    render(<AnalyticsPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Inicia sesión para continuar.');
  });
});

describe('CookieConsent', () => {
  beforeEach(() => localStorage.clear());

  it('asks once and can be asked again', () => {
    render(<CookieConsent />);
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar' }));
    expect(getConsent()).toBe('granted');
    expect(screen.queryByRole('region', { name: 'Consentimiento de analíticas' })).not.toBeInTheDocument();

    act(() => setConsent(null));
    fireEvent.click(screen.getByRole('button', { name: 'Rechazar' }));
    expect(getConsent()).toBe('denied');
  });
});
