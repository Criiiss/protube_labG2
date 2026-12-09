import { useEffect, useState } from 'react';
import './App.css';
import './features.css';
import './profile/profile.css';
import './search/search.css';

import { Header } from './components/home/Header';
import { Sidebar } from './components/home/Sidebar';
import { CategoryBar } from './components/home/CategoryBar';
import { VideoCard } from './components/home/VideoCard';
import type { VideoAction } from './components/home/VideoCard';
import { VideoCarousel } from './components/home/VideoCarousel';
import { VideoPlayer } from './videos/VideoPlayer';

import type { Video } from './data/home';

import { useSession } from './auth/useSession';
import { AuthPage } from './auth/AuthPage';
import { useLibrary } from './home/useLibrary';
import { useCatalog } from './home/useCatalog';
import { useCategories } from './home/useCategories';
import { matchesCategory } from './home/categoryFilter';
import { ProfilePage } from './profile/ProfilePage';
import { PublicProfilePage } from './profile/PublicProfilePage';
import { getEnv } from './utils/Env';
import { SearchPage } from './search/SearchPage';
import { defaultFilters, searchHash } from './search/searchApi';
import { PlaylistDialog } from './playlists/PlaylistDialog';
import { MyPlaylistsPage, PlaylistPage } from './playlists/PlaylistPages';
import { StudioPage } from './studio/StudioPage';
import { WatchPage } from './studio/WatchPage';
import { useStudioNotifications } from './studio/useStudioNotifications';
import { SettingsPage } from './settings/SettingsPage';
import { useSubscriptions } from './subscriptions/useSubscriptions';
import { changeSubscription } from './subscriptions/api';
import { ThemeToggle } from './theme/ThemeToggle';
import { AnalyticsPage } from './analytics/AnalyticsPage';
import { CookieConsent } from './analytics/CookieConsent';
import { noteSource, setConsent, track } from './analytics/track';

/** Every catalogue video (imported or published from Studio) plays in VideoPlayer; /watch?id= is Studio's preview. */
const watchHash = (video: Video) => `/watch?video=${encodeURIComponent(video.id)}`;

function App() {
  const env = getEnv();
  const [expanded, setExpanded] = useState(false);
  const [playlistVideo, setPlaylistVideo] = useState<Video | null>(null);
  const [searchRun, setSearchRun] = useState(0); // bumps to reload results when the same search is submitted again
  const [category, setCategory] = useState('all');
  const [notice, setNotice] = useState('');
  const [location, setLocation] = useState(window.location.hash || '#/');
  const [limit, setLimit] = useState(12);
  const [sort, setSort] = useState('recommended');

  const session = useSession();
  const demoUser = {
    id: 1,
    username: 'usuario_demo',
    displayName: 'Usuario Demo',
    avatarUrl: null,
  };
  const { library, toggle, visit } = useLibrary(session.user?.id);
  const subscriptions = useSubscriptions(session.user?.id);

  const route = location.slice(1).split('?')[0] || '/';
  const params = new URLSearchParams(location.split('?')[1]);
  const catalog = useCatalog(route, session.user?.id);
  const categoryOptions = useCategories(route);
  useEffect(() => {
    if (
      !categoryOptions.loading &&
      !categoryOptions.error &&
      !categoryOptions.categories.some((item) => item.id === category)
    )
      setCategory('all');
  }, [categoryOptions.categories, categoryOptions.loading, categoryOptions.error, category]);
  const showStudioNotifications = useStudioNotifications(session.user?.id, setNotice);

  const publicProfileUsername = params.get('username');
  const selectedVideoId = params.get('video');
  const studioVideoId = params.get('id');

  const isPublicProfilePage = route === '/profile-public' && Boolean(publicProfileUsername);
  const isWatchPage = route === '/watch' && Boolean(selectedVideoId);
  const isStudioWatchPage = route === '/watch' && /^[a-f0-9-]{36}$/.test(studioVideoId || '');

  const isOwnPublicProfile = isPublicProfilePage && publicProfileUsername === session.user?.username;

  useEffect(() => {
    if (isOwnPublicProfile) window.location.replace('#/profile');
  }, [isOwnPublicProfile]);

  useEffect(() => {
    if (route === '/studio' && !session.loading && !session.user) window.location.hash = '/login?next=studio';
  }, [route, session.loading, session.user]);

  useEffect(() => {
    const update = () => {
      const nextLocation = window.location.hash || '#/';

      setLocation(nextLocation);
      setLimit(12);

      window.scrollTo(0, 0);
    };

    window.addEventListener('hashchange', update);

    return () => window.removeEventListener('hashchange', update);
  }, []);

  const videos = catalog.videos;

  const selectedVideo = selectedVideoId ? videos.find((video) => video.id === selectedVideoId) : undefined;

  let filtered = videos.filter((video) => !library.hidden.includes(video.id) && matchesCategory(video, category));

  const collections: Record<string, string[]> = {
    '/library': library.saved,
    '/later': library.later,
    '/liked': library.liked,
    '/history': library.history,
  };

  const names: Record<string, string> = {
    '/library': 'Tu biblioteca',
    '/later': 'Ver más tarde',
    '/liked': 'Vídeos que te gustan',
    '/history': 'Tu historial',
    '/subscriptions': 'Tus suscripciones',
    '/channel': params.get('name') || 'Canal',
  };

  if (collections[route]) {
    filtered = filtered.filter((video) => collections[route].includes(video.id));
  }

  if (route === '/subscriptions') {
    filtered = filtered.filter((video) => subscriptions.includes(video.channel));
  }

  if (route === '/channel') {
    filtered = filtered.filter((video) => video.channel === params.get('name'));
  }

  if (route === '/channel' && params.get('video')) {
    filtered = filtered.filter((video) => video.id === params.get('video'));
  }

  if (route === '/history') {
    filtered.sort((a, b) => library.history.indexOf(a.id) - library.history.indexOf(b.id));
  } else if (sort === 'popular') {
    filtered.sort((a, b) => (b.viewCount || parseFloat(b.views)) - (a.viewCount || parseFloat(a.views)));
  } else if (sort === 'recent') {
    filtered.sort((a, b) =>
      (b.createdAt || b.id).localeCompare(a.createdAt || a.id, undefined, {
        numeric: true,
      })
    );
  }

  const selectVideo = (video: Video, source?: string) => {
    noteSource(route, params.get('q'), source);
    track('click', video.id);

    if (session.user) {
      visit(video.id);
    }

    window.location.hash = watchHash(video);
  };

  async function action(type: VideoAction, video: Video) {
    if (type === 'share') {
      track('share', video.id);
      const link = `${window.location.origin}${window.location.pathname}#${watchHash(video)}`;

      try {
        await navigator.clipboard.writeText(link);
        setNotice('Enlace copiado.');
      } catch {
        setNotice(`Enlace para compartir: ${link}`);
      }

      return;
    }

    if (!session.user) {
      window.location.hash = '/login';
      return;
    }

    if (type === 'playlist') {
      setPlaylistVideo(video);
      return;
    }

    if (type === 'liked') track(library.liked.includes(video.id) ? 'unlike' : 'like', video.id);
    if (type === 'subscriptions') {
      // Saved in the backend; the analytics event is only recorded once it has been saved
      const subscribed = subscriptions.includes(video.channel);
      try {
        await changeSubscription(video.channel, !subscribed);
        track(subscribed ? 'unsubscribe' : 'subscribe', video.id);
        setNotice('Suscripción actualizada.');
      } catch (error) {
        setNotice(error instanceof Error ? error.message : 'No se pudo actualizar la suscripción.');
      }
      return;
    }
    toggle(type, video.id);
    setNotice('Preferencia actualizada en este navegador.');
  }

  const cards = (items: Video[]) => (
    <div className="video-grid">
      {items.map((video) => (
        <VideoCard
          key={video.id}
          video={video}
          onSelect={selectVideo}
          onAction={(type, item) => void action(type, item)}
          selectedActions={[
            ...Object.entries(library)
              .filter(([key, ids]) => key !== 'subscriptions' && ids.includes(video.id))
              .map(([key]) => key),
            ...(subscriptions.includes(video.channel) ? ['subscriptions'] : []),
          ]}
        />
      ))}
    </div>
  );

  const authMode = route.slice(1);

  const isAuthPage = ['login', 'register', 'forgot', 'reset', 'verify', 'resend', 'google-register'].includes(authMode);

  const privatePage = [
    '/profile',
    '/settings',
    '/analytics',
    '/library',
    '/later',
    '/liked',
    '/history',
    '/subscriptions',
    '/playlists',
  ].includes(route);

  const showListing = route !== '/' || category !== 'all';

  let content: React.ReactNode;

  if (isAuthPage) {
    content = <AuthPage key={authMode} mode={authMode} onLogin={session.setUser} />;
  } else if (isStudioWatchPage) {
    content = <WatchPage key={studioVideoId} id={studioVideoId!} />;
  } else if (isWatchPage) {
    if (!selectedVideo && catalog.loading) {
      content = (
        <p className="profile-state" role="status">
          Cargando vídeo...
        </p>
      );
    } else if (!selectedVideo) {
      content = (
        <div className="empty-state">
          <h1>Vídeo no encontrado</h1>
          <p>El vídeo que buscas no está disponible.</p>
          <a href="#/">Volver al inicio →</a>
        </div>
      );
    } else {
      content = <VideoPlayer video={selectedVideo} user={env.PROFILE_DEMO ? demoUser : session.user} />;
    }
  } else if (route === '/watch') {
    content = <p>Vídeo no disponible.</p>;
  } else if (isPublicProfilePage && publicProfileUsername) {
    content = <PublicProfilePage username={publicProfileUsername} />;
  } else if (privatePage && session.loading) {
    content = <p role="status">Comprobando tu sesión…</p>;
  } else if (privatePage && !session.user && !env.PROFILE_DEMO) {
    content = (
      <div className="empty-state">
        <h1>Este espacio es para ti.</h1>
        <p>Inicia sesión para acceder a tu cuenta y a tus listas.</p>
        <a className="primary-button" href="#/login">
          Iniciar sesión
        </a>
      </div>
    );
  } else if (route === '/settings' && session.user) {
    content = (
      <SettingsPage
        userId={session.user.id}
        onLogout={session.logout}
        onAccountDeleted={() => {
          session.setUser(null);
          window.location.hash = '/';
        }}
      />
    );
  } else if (route === '/analytics' && session.user) {
    content = <AnalyticsPage key={params.get('video') ?? 'channel'} initialVideo={params.get('video')} />;
  } else if (route === '/profile' && (session.user || env.PROFILE_DEMO)) {
    content = (
      <ProfilePage
        key={session.user?.id ?? 'demo-profile'}
        userId={session.user?.id ?? 1}
        onUpdated={() => void session.refresh()}
      />
    );
  } else if (route === '/terms') {
    content = (
      <section className="account-page">
        <p className="eyebrow">PROTUBE · PROYECTO ACADÉMICO</p>
        <h1>
          Términos de uso<span>.</span>
        </h1>

        <div className="auth-card">
          <p>
            Esta versión de protube es un proyecto académico. Al crear una cuenta te comprometes a utilizarla de forma
            responsable, respetar a otros usuarios y compartir únicamente contenido para el que tengas permiso.
          </p>

          <p>
            El nombre, usuario, email y fecha de nacimiento se utilizan para gestionar tu cuenta y comprobar la edad
            mínima. La contraseña se almacena cifrada mediante un hash. No compartas tu contraseña con otras personas.
          </p>

          <p>
            Las listas de la home se guardan en este navegador. Esta versión no garantiza la conservación de los datos y
            no debe utilizarse para almacenar información sensible.
          </p>

          <p>
            Con tu permiso recogemos estadísticas anónimas de uso: qué vídeos se ven, cuánto tiempo, desde qué página,
            país aproximado (por el idioma del navegador), idioma y tipo de dispositivo. No guardamos tu dirección IP;
            solo un identificador aleatorio guardado en este navegador. Los creadores ven estos datos agregados en sus
            analíticas.{' '}
            <button type="button" className="text-button" onClick={() => setConsent(null)}>
              Cambiar mis preferencias de analíticas
            </button>
          </p>

          <p>
            Antes de abrir el servicio al público, el responsable del proyecto debe completar y revisar sus condiciones
            y política de privacidad.
          </p>

          <a href="#/register">Volver al registro →</a>
        </div>
      </section>
    );
  } else if (route === '/search') {
    content = <SearchPage key={`${location}#${searchRun}`} params={params} renderVideos={cards} />;
  } else if (route === '/playlists') {
    content = <MyPlaylistsPage />;
  } else if (route === '/playlist') {
    content = <PlaylistPage key={params.get('id')} id={params.get('id') ?? ''} renderVideos={cards} />;
  } else if (route === '/studio') {
    content = session.user ? (
      <StudioPage key={`${session.user.id}:${params.get('edit') || ''}`} editId={params.get('edit')} />
    ) : (
      <p role="status">Comprobando tu sesión…</p>
    );
  } else {
    content = (
      <>
        <div className="page-intro">
          <div>
            <p className="eyebrow">TU PRÓXIMO DESCUBRIMIENTO</p>
            <h1>
              {names[route] || 'Algo bueno te espera'}
              <span>.</span>
            </h1>
          </div>
        </div>

        <div className="catalog-toolbar">
          <label>
            Ordenar por{' '}
            <select
              value={sort}
              onChange={(event) => {
                setSort(event.target.value);
                setLimit(12);
              }}
            >
              <option value="recommended">Recomendados</option>
              <option value="recent">Más recientes</option>
              <option value="popular">Más populares</option>
            </select>
          </label>

          <span className="demo-label">
            Catálogo
            {session.user ? ' · listas guardadas en este navegador' : ''}
          </span>
        </div>

        {catalog.error && (
          <p className="form-message" role="status">
            {catalog.error}
          </p>
        )}

        {catalog.loading ? (
          <div className="video-grid" aria-label="Cargando vídeos" role="status">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="video-skeleton">
                <div />
                <span />
                <span />
              </div>
            ))}
          </div>
        ) : !filtered.length ? (
          <div className="empty-state">
            <h2>Todavía no hay vídeos aquí</h2>

            <p>Cuando se publiquen vídeos de esta sección, aparecerán aquí.</p>
          </div>
        ) : showListing || sort !== 'recommended' ? (
          <section aria-label="Resultados">
            {cards(filtered.slice(0, limit))}

            {filtered.length > limit && (
              <button className="load-more" onClick={() => setLimit(limit + 12)}>
                Cargar más vídeos
              </button>
            )}
          </section>
        ) : (
          <>
            <section aria-label="Vídeos para ti">{cards(filtered.slice(0, 3))}</section>

            {filtered.length > 3 && (
              <section className="featured-section">
                <div className="section-heading">
                  <div>
                    <p className="eyebrow">EN EL PUNTO DE MIRA</p>
                    <h2>Descubre tu siguiente favorito</h2>
                  </div>

                  <span>Una selección para explorar</span>
                </div>

                <VideoCarousel
                  videos={filtered.slice(3, 11)}
                  onSelect={(video) => selectVideo(video, 'recommended')}
                  onAction={(type, video) => void action(type, video)}
                />
              </section>
            )}

            {filtered.length > 11 && (
              <section>
                <div className="section-heading">
                  <h2>Sigue explorando</h2>
                  <span>Siempre hay algo más que ver</span>
                </div>

                {cards(filtered.slice(11, 17 + Math.max(0, limit - 12)))}

                {filtered.length > 17 + Math.max(0, limit - 12) && (
                  <button className="load-more" onClick={() => setLimit(limit + 12)}>
                    Cargar más vídeos
                  </button>
                )}
              </section>
            )}
          </>
        )}
      </>
    );
  }

  return (
    <div className={`app-shell ${expanded ? 'menu-expanded' : ''}`}>
      <ThemeToggle />
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
      >
        Saltar al contenido
      </a>

      <Header
        onSearch={(q) => {
          const next = searchHash({ ...defaultFilters, q });
          if (window.location.hash === `#${next}`) setSearchRun((run) => run + 1);
          else window.location.hash = next;
        }}
        searchValue={route === '/search' ? (params.get('q') ?? '') : ''}
        onAction={setNotice}
        onNotifications={showStudioNotifications}
        user={session.user}
        sessionLoading={session.loading}
        onLogout={() => void session.logout().catch((error) => setNotice(error.message))}
      />

      <Sidebar
        expanded={expanded}
        onToggle={() => setExpanded(!expanded)}
        subscriptions={session.user ? subscriptions : []}
        route={route}
      />

      <div className="content-shell">
        {!isAuthPage &&
          ![
            '/profile',
            '/settings',
            '/analytics',
            '/terms',
            '/profile-public',
            '/watch',
            '/search',
            '/playlist',
            '/playlists',
            '/studio',
          ].includes(route) && (
            <CategoryBar
              categories={categoryOptions.categories}
              loading={categoryOptions.loading}
              error={categoryOptions.error}
              onRetry={categoryOptions.reload}
              selected={category}
              onSelect={(value) => {
                setCategory(value);
                setLimit(12);
              }}
            />
          )}

        <main id="main-content" tabIndex={-1}>
          {content}
        </main>
      </div>

      {playlistVideo && (
        <PlaylistDialog
          video={playlistVideo}
          onClose={(message) => {
            setPlaylistVideo(null);
            if (message) setNotice(message);
          }}
        />
      )}

      <CookieConsent />

      {notice && (
        <div className="notice" role="status">
          <span>{notice}</span>

          <button aria-label="Cerrar aviso" onClick={() => setNotice('')}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
