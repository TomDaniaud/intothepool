import { createExtranatClient, type ExtranatClient } from "./extranat/client";
import { createHttpClient, type HttpClientOptions } from "./http/client";
import { createLiveFfnClient, type LiveFfnClient } from "./liveffn/client";

export interface FfnClient {
  liveffn: LiveFfnClient;
  extranat: ExtranatClient;
}

/**
 * Point d'entrée de la librairie. Toutes les sources partagent le même client HTTP,
 * donc la même file d'attente : la politesse envers la FFN est globale.
 */
export function createFfnClient(options: HttpClientOptions = {}): FfnClient {
  const http = createHttpClient(options);
  const { onError } = options;
  return {
    liveffn: createLiveFfnClient({ http, onError }),
    extranat: createExtranatClient(http, { onError }),
  };
}
