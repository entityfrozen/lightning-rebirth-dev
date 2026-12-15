# Chroma 1.2 — Connected

Development branch only. Existing production deployments and data stay untouched.

## First slice
- Quad Chess: 14×14 cross, 160 playable squares, 64 pieces, local pass-and-play and private four-seat rooms.
- Custom king-capture FFA and opposite-color teams; freeze or remove defeated armies, promotion, resignation, ready state, room-code reconnection. No check, castling or en passant yet. 600-ply draw cap.
- New reusable versioned room endpoint with server-validated moves, private membership, conditional D1 writes and 24-hour room expiry. Legacy room records remain unchanged; 1.2 classic chess and Connect 4 now use the new room endpoint.
- Accessible cross-board layout and seat colors. No third-party art.

## Arcade additions
- Local Minesweeper with safe first click, flag mode, flood reveal and win/loss states.
- Searchable app library and distinct new-game card styles.

## Additional games and multiplayer
- Local Tetris (formerly Blockfall).
- Chess and Connect 4 use shared ready-up rooms; Quad Chess and two-player games support unanimous rematch votes.
- Existing games still need visual and competitive-mode refinements.

## Connections first implementation
- Friends and friend requests, blocking, profile visibility, bios, accent and preset banners, presence while Connections is open.
- Private direct/group messages, replies, editing, deletion, reactions, typing indicators, unread markers, reported-message snapshots and staff review.
- Friends-only direct messages, membership-scoped reads and writes. No external image URLs or unrestricted file uploads.
- Pending integration/security testing; no production schema applied.

## Chess, navigation and library additions
- Bounded offline chess search, flip board, in-app promotion, local undo, live move timeline and replay of current match, PGN copy and check/last-move highlights.
- Game categories, device-local account-scoped favorites and recent games, Ctrl/Cmd+K command palette and global social activity notifications.
- D1 reaction queries capped below the current 100-parameter limit; thread members fetched in one query.

## Release backlog (not implemented)
- Chess: rated/casual, clocks, engine difficulty, themes, spectating, persisted match history, saved replays, tournaments; Quad Chess standard checkmate modes, time controls and optional rules.
- Multiplayer: public/private lobby discovery, invites, parties, spectator permission, recovery, reliable state sync, matchmaking, rematch vote, ratings, abuse protection.
- Social: activity details, group invite consent and group management, history pagination UI, multi-account integration tests.
- Profiles: uploaded avatars and banners, badges, achievements, stats and match history. Moderation, audit history and safe upload validation.
- Apps: redesign library and existing games, account-synced favorites, cloud saves. Online Tetris.
- Interface: common components, custom context menus, skeleton loading, reduced motion, responsive layouts, sound controls, themes and update center.
- Extras: seasonal leaderboards, tournaments, achievements, activity summaries.
- Release: isolated staging database, migrations/backups, multi-account integration tests, mobile/keyboard testing, abuse tests and rollback plan before production rollout.

## Test deployment
Original Chroma Pages project runs the standalone test API with TEST_DB. No production service calls, credentials, records or browser proxy. Test accounts are approved immediately, ordinary member role only. The browser and external AI credentials are unavailable. No production rollout.

## Release visual preference
Restore the original Apps heading, card grid, card backgrounds, and original game order. Keep the remaining games and game-specific controls. Remove library search, filters, favorite stars and recent-list UI at the user's request.

## Arcade visual refresh
Tetris and Stack have dedicated responsive game cabinets, score panels, custom game icons, device-local best scores and end-of-round overlays. Tetris shows the next piece and landing guide; Stack uses shaded tower blocks and animated cutoffs.

## Profile presentation refresh
Shared profile cards open from public chat, private messages and Friends. Account and My profile expose the same editor with live banner and accent preview, bio length, save/reset controls, presence and visibility settings. Uses the existing profile and relationship API; image uploads are not included.

Profile refinement: compact popouts beside chat authors, illustrated default avatars, a single primary action, secondary actions in a menu and a simplified editor. Custom uploaded images remain unsupported.

## Members and game invites
Chat has a member directory and member action menu instead of profile cards. Private invitations use the existing friend-only direct-message and room APIs; joining an invitation opens the game lobby directly. The directory uses bounded existing prefix search, so a crowded directory may be partial. Profile appearance data is retained but no longer displayed or editable; messaging and presence settings remain available.

Game invites now use a dedicated authenticated route for any eligible member, including non-friends. The room must be valid and the sender must belong to it; blocks, mute restrictions, duplicate prevention and rate limits apply. Ordinary DMs remain friends-only.

## Apps+ polish
Reworked direct messages with grouped messages, conversation search, drafts, an emoji composer, reply/edit shortcuts and compact message actions. Apps+ adds library filtering, consistent game panels, player seats, better chess and Connect 4 boards, 2048 local best score and controls, and Minesweeper difficulty, timer, best time and number chording. Quad Chess ignores unchanged room polling responses to prevent board redraws. Existing games and room protocols are retained.

## Chat polish and Chaos Chess
Public chat shares the DM row style, highlights direct mentions, shows mention previews in notifications, and includes a quick game invite picker. The paginated member directory exposes online status only under existing privacy rules. Admins may create explicitly labeled Chaos Chess rooms with synchronized temporary piece resize, flip, glow, reset and legal opponent-move controls. Normal rooms are unaffected, and admin privileges are verified on the server.

## Chess hub
Classic, Quad Chess, and five bot choices share the Chess hub. Stockfish.js 19.0.1 lite single-threaded runs in a local Web Worker with pinned asset checksums. Beginner character Elo is a difficulty label and uses deliberately weak engine-ranked moves; Amare uses unrestricted engine strength. Move-review labels are estimated centipawn-loss categories, not Chess.com classifications. Live online analysis unlocks only after the game ends. The Owner Panel is available to seated admins in ordinary classic multiplayer rooms, and applied actions appear to both players. Former Chaos rooms remain compatible.

### Faster Stockfish and bot owner controls
Bot and review searches use separate reusable workers, prewarm the bot engine, and use short bounded search times. Amare's unrestricted search is intentionally capped at 650 ms per move for responsiveness (actual speed depends on the device). Admins can resize, flip, glow, pause and force legal replies in local bot matches; ordinary accounts do not receive these controls. Online owner powers still use the authenticated server route.

### Admin bot sandbox
Reality Override adds Stockfish-assisted white moves and autoplay, real null-move skips while the opponent is not in check, weak-move mode, rewind, persistent per-piece visuals and board skins. Null moves are recorded in history; the bot must escape checks normally to keep valid positions. All new engine and skip powers are local bot-only controls; existing online owner effects remain unchanged.

### Piece editor
Admin bot games have an independent local fairy-chess sandbox, initialized from the live board. The editor supports white/black summons, actual 2×2 colossal knights, cardinal four-way kings, Cirno Fumo (teleport and ice shards), Mahoraga (adaptation and wheel strike), Dragon, and standard pieces. Sandbox win condition is king capture, without check/castling/en passant. Stockfish is queried only for compatible proxy positions and legal moves; a variant-aware heuristic handles incompatible positions. Exit restores the unmodified standard game. Existing online admin features are unchanged.

### Chess studio and matchmaking
Chess now uses a board-first layout inspired by the provided reference, with bot selection, original avatars, private/local play and public queues. Classic (2), Quad free-for-all (4) and Quad teams (4) use atomic D1 room creation/assignment, blocked-pair filtering, 35-second waiting-ticket expiry and cancelable polling. Matched players enter a room and ready up. Matches are unrated. Continue restores the latest local bot game during the current Apps session.

### Chess 2.0
Board-first interface without a secondary navigation rail. Original shaded ivory/ebony Staunton SVGs and textured maple/walnut squares are the default, with tournament green and slate alternatives. Bot selection, public matchmaking, and private/local play are shown together. Player portraits remain TBD. Classic chess supports click or pointer drag, legal move markers, captured pieces, and elapsed local time (not countdown time controls). Online matches remain unrated and untimed. The armory uses the same new standard-piece artwork; all custom rules remain unchanged.

### Tournament client and unrestricted owner editor
The default piece art is the CC0 RhosGFX set, with stable square/grid sizing and a tournament-green board. The owner controls are on a compact separate tab. Admins in started classic online rooms can convert the board to the shared custom-piece ruleset, overwrite occupied squares, erase pieces (including kings), relocate pieces, convert armies, freeze the opponent, set the turn or declare victory. The server checks admin role, room membership and room version; ordinary players can only play their own turn. The editor also supports local bot matches. Online participants see the modified match label and receive the same authoritative board. Restoring standard chess returns to the exact prior SAN history. No ranked match support.
