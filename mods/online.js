// =============================================================
//  mods/online.js · ONLINE ROOM (2–4)      🔒 starts LOCKED
//
//  2 to 4 players, everyone against everyone. The host makes a
//  room and gets a room code. The others type that code to join.
//  Only people with the code can come in, so share it only with
//  people you know.
//
//  nickname   = your name in the room: 3 to 12 letters or
//               numbers, no spaces. NEVER your real name.
//  color      = your colour in the room, like "#2ee6ff"
//  codeLength = letters in the room code      → 4 to 8
//               Longer codes are harder for strangers to guess.
//  sendRate   = messages per second to the other player
//                                              → 10 to 30
//               More = smoother, but more data to send.
//  tagsToWin  = tags needed to win a round     → 3 to 10
//  maxPlayers = players in your room, you too  → 2 to 4
//
//  reason     = WHY you chose these settings. At least 5 words.
//
//  Stay safe online:
//   - The room code is the only key to your room. Share it only
//     with people you know, in a private message or face to face.
//   - Your nickname is all the other player sees.
//   - Want to stop? Press L and choose "Leave room".
// =============================================================

export const online = {
  nickname: "PixelFox",
  color: "#2ee6ff",
  codeLength: 6,
  sendRate: 20,
  tagsToWin: 5,
  maxPlayers: 4,
  reason: "A bonus for two tags in a row rewards steady play and keeps duels exciting.",
};

// MATCH RULE · CODE · Runs on your screen each time you tag out
//  another player. Tell ChatGPT your rule in words: "two tags in
//  a row give a bonus tag", "heal 20 after each tag"…
export function onTag(match, api) {
  if (match.streak >= 2) {
    match.bonus(1);
    api.say("BONUS");
  }
}
