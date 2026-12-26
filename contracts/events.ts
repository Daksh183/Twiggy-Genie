export async function* parseEvents(response: Response) {
  const reader = response
    .body!.pipeThrough(new TextDecoderStream())
    .getReader();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const frames = buffer.split("\n\n");
      buffer = frames.pop()!;
      for (const frame of frames)
        if (frame.startsWith("data: ")) yield JSON.parse(frame.slice(6));
    }
  } finally {
    reader.releaseLock();
  }
}
