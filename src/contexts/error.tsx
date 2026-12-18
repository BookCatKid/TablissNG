import { useSyncExternalStore } from "react";

import { capture, getErrorLog, onError } from "../errorHandler";

export const useErrors = () => useSyncExternalStore(onError, getErrorLog);

export const usePushError = () => capture;
