import "./Bing.sass";

import { type FC, useEffect, useRef, useState } from "react";

import { capture } from "../../../errorHandler";
import BaseBackground from "../base/BaseBackground";
import { getImage } from "./api";
import { defaultData, Props } from "./types";

const Bing: FC<Props> = ({ cache, data = defaultData, loader, setCache }) => {
  const [image, setImage] = useState(cache);
  const mounted = useRef(false);

  useEffect(() => {
    const display = mounted.current || !image;
    mounted.current = true;
    let active = true;
    getImage(data, loader)
      .then((next) => {
        if (!active) return;
        setCache(next);
        if (display) setImage(next);
      })
      .catch(capture);
    return () => {
      active = false;
    };
  }, [data.locale, data.date, data.customDate]);

  const leftInfo = image?.title
    ? [
        {
          label: image.title,
          url: `https://www.bing.com/search?q=${encodeURIComponent(image.title)}`,
        },
      ]
    : [];

  const rightInfo = image?.copyright
    ? {
        label: image.copyright,
      }
    : null;

  return (
    <BaseBackground
      containerClassName="Bing fullscreen"
      url={image?.url ?? null}
      showControls={false}
      showInfo={data.showTitle}
      leftInfo={leftInfo}
      rightInfo={rightInfo}
    />
  );
};

export default Bing;
