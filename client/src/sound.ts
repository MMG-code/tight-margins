// Sound contract. The Achievements agent owns this file and replaces the stub
// with a WebAudio synth (no audio files). Must never throw and must stay
// silent until the first user gesture.
export type SoundName = "tap" | "flip" | "sign" | "goal" | "whistle" | "win" | "lose" | "unlock" | "error";
export function play(_name: SoundName): void {}
export function isMuted(): boolean { return false; }
export function setMuted(_m: boolean): void {}
export function subscribeMute(_fn: (muted: boolean) => void): () => void { return () => {}; }
