const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function makeRoomCode(len = 6) {
  let out = "";
  for (let i = 0; i < len; i++) {
    out += CHARS[Math.floor(Math.random() * CHARS.length)];
  }
  return out;
}

export function myParticipantKey(roomId) {
  const storageKey = `ldr-pb-role-${roomId}`;
  return storageKey;
}
