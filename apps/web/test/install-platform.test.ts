import { describe, expect, it } from "vitest";
import { installPlatform } from "../src/lib/install-platform";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/138.0.7204.156 Mobile/15E148 Safari/604.1";
const IPHONE_INSTAGRAM =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 390.0.0.28.85";
const IPAD_DESKTOP =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36";
const DESKTOP_CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36";

describe("installPlatform", () => {
  it("reconnaît Safari sur iPhone", () => {
    expect(installPlatform(IPHONE_SAFARI, 5)).toBe("ios-safari");
  });

  it("renvoie vers Safari depuis Chrome iOS ou une app", () => {
    expect(installPlatform(IPHONE_CHROME, 5)).toBe("ios-other");
    expect(installPlatform(IPHONE_INSTAGRAM, 5)).toBe("ios-other");
  });

  it("reconnaît un iPad qui se présente comme un Mac", () => {
    expect(installPlatform(IPAD_DESKTOP, 5)).toBe("ios-safari");
    expect(installPlatform(IPAD_DESKTOP, 0)).toBe("other");
  });

  it("reconnaît Android et laisse l'ordinateur de côté", () => {
    expect(installPlatform(ANDROID_CHROME, 5)).toBe("android");
    expect(installPlatform(DESKTOP_CHROME, 0)).toBe("other");
  });
});
