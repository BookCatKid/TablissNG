import "./Palette.sass";

import type { FC } from "react";

import { useCachedEffect } from "../../../hooks";
import { SECONDS } from "../../../utils";
import { getRandomColorPalette } from "./api";
import Color from "./Color";
import { defaultData, Props } from "./types";

const Palette: FC<Props> = (props) => {
  const { cache, data = defaultData } = props;
  const { loading, error } = useCachedEffect(
    props,
    getRandomColorPalette,
    data.refreshInterval * SECONDS,
  );
  if (error && !cache?.palette.length) return null;

  if (loading || !cache?.palette.length) {
    return (
      <div className="Palette is-loading">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="Color" />
        ))}
      </div>
    );
  }

  return (
    <div className="Palette">
      {cache.palette.map((color, index) => (
        <Color
          key={index}
          displayColor={color}
          format={data.colorFormat.replace("_hidden", "") as "hex" | "rgb"}
          showLabel={!data.colorFormat.endsWith("_hidden")}
        />
      ))}
    </div>
  );
};

export default Palette;
