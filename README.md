# Silly Wall

Interactive cross-platform wall where people join by QR code.

- Desktop mode: live user grid + controller tools (reactions, polls, tap-race mini-game)
- Portrait mobile mode: personal profile playground + voting + tap gameplay
- Realtime sync: Socket.IO
- Persistence: MongoDB

## Quick Start (Local)

1. Install dependencies.

```bash
npm install
```

2. Ensure environment variables are set in `.env`.

Minimum:

```bash
MONGODB_URI=mongodb://localhost:27017/silly
JWT_SECRET=replace-this
BASE_URL=http://localhost:4000
PORT=4000
SESSION_TTL_HOURS=24
```

3. Start app.

```bash
npm start
```

4. Open `http://localhost:4000`.

## Docker Start

```bash
docker compose up --build
```

This starts:

- `app` on port `4000`
- `mongo` on port `27017`

## Cloudflare Tunnel (Public Access)

1. Create a Cloudflare tunnel and get a token.
2. Set `CLOUDFLARE_TUNNEL_TOKEN` in shell or `.env`.
3. Start cloud profile:

```bash
docker compose --profile cloud up --build
```

## How It Works

1. Desktop user clicks **Create Session**.
2. QR appears with join URL (`/?session=XXXXXX`).
3. Mobile scans QR or pastes session code.
4. Mobile edits profile; desktop wall updates in realtime.
5. Controllers can send reactions, run polls, and start tap-race.

## API Endpoints

- `GET /api/health`
- `POST /api/sessions`
- `POST /api/join`

## Socket Events

Client emits:

- `profile:update`
- `reaction:send`
- `poll:create`
- `poll:vote`
- `game:start`
- `game:tap`

Server emits:

- `session:state`
- `reaction:new`

## Notes

- User identity is bound to a generated `deviceId` in `localStorage`.
- Session membership and profile data persist in MongoDB.
- Session documents auto-expire with TTL based on `SESSION_TTL_HOURS`.
