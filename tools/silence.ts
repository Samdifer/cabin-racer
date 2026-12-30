import type { Page } from "playwright-core";

export async function silence(page: Page) {
  if (page.context().browser()?.browserType().name() !== "webkit") return;
  await page.addInitScript(() => {
    const outputs = new WeakMap<AudioContext, MediaStreamAudioDestinationNode>();
    Object.defineProperty(AudioContext.prototype, "destination", {
      get(this: AudioContext) {
        let output = outputs.get(this);
        if (!output) {
          output = this.createMediaStreamDestination();
          outputs.set(this, output);
        }
        return output;
      },
    });

    const mixed = new WeakSet<HTMLMediaElement>();
    const wire = AudioContext.prototype.createMediaElementSource, play = HTMLMediaElement.prototype.play;
    AudioContext.prototype.createMediaElementSource = function (media) {
      const source = wire.call(this, media);
      mixed.add(media);
      return source;
    };
    HTMLMediaElement.prototype.play = function () {
      if (!mixed.has(this)) this.muted = true;
      return play.call(this);
    };
  });
}
