# E2E tests (Playwright)
## Run them locally

```shell
docker compose up -d --build
 
cd e2e
npm ci
npx playwright install chrome ffmpeg   # Chrome plays H.264; ffmpeg records the video of failed tests
npx playwright test
 
npx playwright show-report

```

## What is covered

| Spec | Test | Requirement |
|---|---|---|
| `auth.setup.ts` | Registers a new account (captcha), opens the verification email in Mailpit, verifies it and logs in. The session is reused by the logged-in tests | US-01, US-02 |
| `guest.spec.ts` | Browses the catalogue and opens a video with its information | US-04, US-05 |
| | Plays a video imported by the videoGrabber (play, pause, seek) | US-05 |
| | A guest who tries to comment is sent to log in and comes back to the video | US-09 |
| | Filters the catalogue by category | US-04 |
| | Wrong credentials show an error and keep the user logged out | US-02 |
| | Studio asks to log in first | US-06 |
| `search.spec.ts` | Finds a video of the catalogue by a word of its title | US-08 |
| | Shows a friendly message when nothing matches | US-08 |
| `comments.spec.ts` | Comments a video, likes the comment and replies to it | US-09, US-10 |
| `studio.spec.ts` | Uploads a video, waits until FFmpeg processes it and plays it | US-06, US-07 |

## Configuration

* `playwright.config.ts`: Chrome (`channel: 'chrome'`), 1 worker (the tests share the database), 1 retry in CI, trace, screenshot and video kept only on failure.
* Projects: `setup` (creates the account), `guest` (no session) and `logged-in` (uses `.auth/user.json`).
* Emails are read through the Mailpit API (`http://localhost:8025/api/v1/...`).
* `fixtures/sample.mp4` is the small video uploaded by the Studio test.

