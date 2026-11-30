/**
 * Appareil vu par le tutoriel d'installation sur l'écran d'accueil :
 * - ios-safari : iPhone ou iPad dans Safari (Partager → Sur l'écran d'accueil) ;
 * - ios-other : iPhone ou iPad dans un autre navigateur ou une app (Instagram…) : passer par Safari ;
 * - android : téléphone Android (bouton natif si le navigateur le propose, sinon menu ⋮) ;
 * - other : ordinateur, rien à proposer d'office.
 */
export type InstallPlatform = "ios-safari" | "ios-other" | "android" | "other";

export const INSTALL_PLATFORMS: readonly InstallPlatform[] = [
  "ios-safari",
  "ios-other",
  "android",
  "other",
];

// Navigateurs iOS autres que Safari, et navigateurs intégrés aux apps
const IOS_OTHER =
  /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|YaBrowser|DuckDuckGo|GSA\/|FBAN|FBAV|Instagram|Line\/|Snapchat|TikTok|LinkedInApp|Twitter/;

export function installPlatform(userAgent: string, maxTouchPoints = 0): InstallPlatform {
  // Un iPad récent se présente comme un Mac : on le reconnaît à son écran tactile
  const ios =
    /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  if (ios)
    return IOS_OTHER.test(userAgent) || !/Safari\//.test(userAgent) ? "ios-other" : "ios-safari";
  if (/Android/.test(userAgent)) return "android";
  return "other";
}
