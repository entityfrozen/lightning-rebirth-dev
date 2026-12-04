# Chroma 1.2 — Connected

Development branch only. Existing production deployments and data stay untouched.

## First slice
- Quad Chess: 14×14 cross, 160 playable squares, 64 pieces, local pass-and-play and private four-seat rooms.
- Custom king-capture FFA and opposite-color teams; freeze or remove defeated armies, promotion, resignation, ready state, room-code reconnection. No check, castling or en passant yet. 600-ply draw cap.
- New reusable versioned room endpoint with server-validated moves, private membership, conditional D1 writes and 24-hour room expiry. Legacy room records remain unchanged; 1.2 classic chess and Connect 4 now use the new room endpoint.
- Accessible cross-board layout and seat colors. No third-party art.

## Arcade additions
- Local Minesweeper with safe first click, flag mode, flood reveal and win/loss states.
- Local Reversi with legal capture highlighting, automatic pass and scoring.
- Searchable app library and distinct new-game card styles.

## Additional games and multiplayer
- Local Battleship, Blockfall, TypeRush and Draw & Guess.
- Chess and Connect 4 use shared ready-up rooms; Quad Chess and two-player games support unanimous rematch votes.
- Existing games still need visual and competitive-mode refinements.

## Connections first implementation
- Friends and friend requests, blocking, profile visibility, bios, accent and preset banners, presence while Connections is open.
- Private direct/group messages, replies, editing, deletion, reactions, typing indicators, unread markers, reported-message snapshots and staff review.
- Friends-only direct messages, membership-scoped reads and writes. No external image URLs or unrestricted file uploads.
- Pending integration/security testing; no production schema applied.

## Release backlog (not implemented)
- Chess: rated/casual, clocks, stronger computer, promotion dialog, themes, spectating, history, replays, tournaments; Quad Chess standard checkmate modes, time controls and optional rules.
- Multiplayer: public/private lobby discovery, invites, parties, spectator permission, recovery, reliable state sync, matchmaking, rematch vote, ratings, abuse protection.
- Social: global notifications, activity, group invite consent and group management, history pagination UI, multi-account integration tests.
- Profiles: uploaded avatars and banners, badges, achievements, stats and match history. Moderation, audit history and safe upload validation.
- Apps: redesign library and existing games, categories, search, favorites, recent games, cloud saves. Online versions of Reversi, Battleship, Blockfall, TypeRush and Draw & Guess.
- Interface: common components, custom context menus, command palette, skeleton loading, reduced motion, responsive layouts, sound controls, themes and update center.
- Extras: seasonal leaderboards, tournaments, achievements, activity summaries.
- Release: isolated staging database, migrations/backups, multi-account integration tests, mobile/keyboard testing, abuse tests and rollback plan before production rollout.
