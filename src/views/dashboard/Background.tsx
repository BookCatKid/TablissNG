import type { FC } from "react";

import { MEDIA_CACHE_KEY } from "../../db/mediaCache";
import { db } from "../../db/state";
import { useMediaCacheId } from "../../hooks/useMediaCacheId";
import { useValue } from "../../lib/db/react";
import { getConfig } from "../../plugins";
import Plugin from "../shared/Plugin";

const Background: FC = () => {
  const mediaCacheId = useMediaCacheId();
  const background = useValue(db, "background");

  const { dashboardComponent, defaultData } = getConfig(background.key);

  return (
    <div className="Background">
      <Plugin
        id={background.id}
        cacheId={
          background.key === MEDIA_CACHE_KEY ? mediaCacheId : background.id
        }
        component={dashboardComponent}
        defaultData={defaultData}
      />
    </div>
  );
};

export default Background;
