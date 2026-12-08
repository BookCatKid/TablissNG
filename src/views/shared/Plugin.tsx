import type { ComponentType, FC } from "react";
import { withErrorBoundary } from "react-error-boundary";

import { capture as captureException } from "../../errorHandler";
import { useApi } from "../../hooks";
import { API } from "../../plugins";
import Crashed from "./Crashed";

type Props = {
  id: string;
  cacheId?: string;
  component: ComponentType<API<any, any>>;
  defaultData: unknown;
};

const Plugin: FC<Props> = ({
  id,
  cacheId,
  component: Component,
  defaultData,
}) => {
  // Create plugin API
  const api = useApi(id, defaultData, cacheId);

  return <Component {...api} />;
};

export default withErrorBoundary(Plugin, {
  FallbackComponent: Crashed,
  onError: (error: unknown, _info: any) => {
    const err = error instanceof Error ? error : new Error(String(error));
    captureException(err);
  },
});
