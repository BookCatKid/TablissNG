import {
  type CSSProperties,
  type FC,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { FormattedMessage } from "react-intl";

import { setWidgetDisplay } from "../../db/action";
import { db, WidgetDisplay } from "../../db/state";
import { Icon } from "../../icons";
import { useKey } from "../../lib/db/react";
import { pluginMessages } from "../../locales/messages";
import { parseFontFamilyAndFeatures } from "../../utils";
import FloatingButton from "../shared/FloatingButton";
import MoveableWrapper from "./MoveableWrapper";

interface WidgetProps extends WidgetDisplay {
  id: string;
  children: ReactNode;
  keepInViewport?: boolean;
}

const visiblePosition = (
  pixel: number,
  layoutSize: number,
  renderedSize: number,
  viewportSize: number,
) => {
  const travel = viewportSize - layoutSize;
  const inset = (renderedSize - layoutSize) / 2 + 1;
  return renderedSize >= viewportSize
    ? travel / 2
    : Math.max(inset, Math.min(travel - inset, pixel));
};

const Widget: FC<WidgetProps> = ({
  id,
  children,
  keepInViewport = false,
  colour,
  fontFamily,
  fontSize = 24,
  scale = 1,
  rotation = 0,
  textOutline,
  textOutlineStyle = "basic",
  textOutlineSize = 1,
  textOutlineColor = "#000000",
  fontWeight,
  fontStyle,
  textDecoration,
  position,
  x = window.innerWidth / 2,
  y = window.innerHeight / 2,
  xPercent = 50,
  yPercent = 50,
  isEditingPosition = false,
  customClass,
  useAccentColor,
}) => {
  const widgetRef = useRef<HTMLDivElement>(null);
  const [accent] = useKey(db, "accent") || ["#3498db"];

  // Calculate pixel position from percentage
  // Uses "travel space" (viewport size - widget size) for better responsiveness
  const getPixelPosition = useCallback(() => {
    if (xPercent !== undefined && yPercent !== undefined && widgetRef.current) {
      const travelX = window.innerWidth - widgetRef.current.offsetWidth;
      const travelY = window.innerHeight - widgetRef.current.offsetHeight;
      let pixelX = (xPercent / 100) * travelX;
      let pixelY = (yPercent / 100) * travelY;
      if (keepInViewport) {
        // Free positions use layout dimensions, but centered transforms can
        // expand a quote past the viewport. Preserve its saved coordinates
        // and only correct the displayed position when it would be clipped.
        const bounds = widgetRef.current.getBoundingClientRect();
        pixelX = visiblePosition(
          pixelX,
          widgetRef.current.offsetWidth,
          bounds.width,
          window.innerWidth,
        );
        pixelY = visiblePosition(
          pixelY,
          widgetRef.current.offsetHeight,
          bounds.height,
          window.innerHeight,
        );
      }
      return { x: pixelX, y: pixelY };
    }
    return { x: x || 0, y: y || 0 };
  }, [x, y, xPercent, yPercent, keepInViewport]);

  const [offset, setOffset] = useState(() => ({ x: x || 0, y: y || 0 }));

  // Migration: Convert existing pixel coordinates to percentages if needed
  useEffect(() => {
    if (
      position === "free" &&
      (xPercent === undefined || yPercent === undefined) &&
      x !== undefined &&
      y !== undefined
    ) {
      if (widgetRef.current) {
        const travelX = window.innerWidth - widgetRef.current.offsetWidth;
        const travelY = window.innerHeight - widgetRef.current.offsetHeight;
        const newXPercent = travelX !== 0 ? (x / travelX) * 100 : 0;
        const newYPercent = travelY !== 0 ? (y / travelY) * 100 : 0;
        setWidgetDisplay(id, { xPercent: newXPercent, yPercent: newYPercent });
      }
    }
  }, [position, x, y, xPercent, yPercent, id]);

  // Update offset when percentage changes or window resizes
  useEffect(() => {
    if (position === "free") {
      const pos = getPixelPosition();
      setOffset(pos);
    }
  }, [position, getPixelPosition, scale, rotation]);

  // Handle window resize or widget size changes to maintain relative positioning
  useEffect(() => {
    if (position !== "free" || !widgetRef.current) return;

    const handleResize = () => {
      setOffset(getPixelPosition());
    };

    // Listen for window resize
    window.addEventListener("resize", handleResize);

    // Listen for widget's own size changes (e.g. content updates)
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(widgetRef.current);

    return () => {
      window.removeEventListener("resize", handleResize);
      resizeObserver.disconnect();
    };
  }, [position, getPixelPosition, scale, rotation]);

  const parsedFont = parseFontFamilyAndFeatures(fontFamily || "");

  // Handle transform updates from MoveableWrapper
  const handleTransformEnd = useCallback(
    (transform: {
      x?: number;
      y?: number;
      xPercent?: number;
      yPercent?: number;
      scale?: number;
      rotation?: number;
    }) => {
      setWidgetDisplay(id, {
        position: "free",
        ...transform,
      });

      // Update local offset if position changed
      if (transform.x !== undefined && transform.y !== undefined) {
        setOffset({ x: transform.x, y: transform.y });
      }
    },
    [id],
  );

  const handleSave = () => {
    if (widgetRef.current) {
      const travelX = window.innerWidth - widgetRef.current.offsetWidth;
      const travelY = window.innerHeight - widgetRef.current.offsetHeight;
      const newXPercent = travelX !== 0 ? (offset.x / travelX) * 100 : 0;
      const newYPercent = travelY !== 0 ? (offset.y / travelY) * 100 : 0;

      setWidgetDisplay(id, {
        position: "free",
        x: offset.x,
        y: offset.y,
        xPercent: newXPercent,
        yPercent: newYPercent,
        isEditingPosition: false,
      });
    } else {
      setWidgetDisplay(id, { isEditingPosition: false });
    }
  };

  const transformOriginMap: Record<string, string> = {
    topLeft: "top left",
    topCentre: "top center",
    topRight: "top right",
    middleLeft: "center left",
    middleCentre: "center center",
    middleRight: "center right",
    bottomLeft: "bottom left",
    bottomCentre: "bottom center",
    bottomRight: "bottom right",
    free: "center center",
  };

  const styles: CSSProperties & { "--widget-scale": number } = {
    "--widget-scale": scale > 0 ? scale : 1,
    position: position === "free" ? "absolute" : "relative",
    color: useAccentColor ? accent : colour,
    fontFamily: parsedFont.family || fontFamily,
    fontSize: `${fontSize}px`,
    fontWeight,
    fontStyle,
    textDecoration,
    ...parsedFont.style,
    // Only apply scale/rotation if NOT editing (moveable handles this during edit)
    transform: isEditingPosition
      ? undefined
      : `scale(${scale}) rotate(${rotation}deg)`,
    transformOrigin: transformOriginMap[position] || "center center",
    ...(position === "free" && {
      left: `${offset.x}px`,
      top: `${offset.y}px`,
      display: "inline-block",
      whiteSpace: "nowrap",
    }),
  };

  let classNames = `Widget ${fontWeight ? "weight-override" : ""}`;
  if (customClass) {
    classNames += ` ${customClass}`;
  }
  if (isEditingPosition) {
    classNames += " drag-selected";
  }

  const renderContent = () => {
    const outlineStyle = textOutline ? (textOutlineStyle ?? "basic") : null;

    return (
      <div ref={widgetRef} className={classNames} style={styles}>
        {textOutline && outlineStyle === "basic" ? (
          <div
            style={{
              textShadow: `
              -1px -1px 0 ${textOutlineColor},
              1px -1px 0 ${textOutlineColor},
              -1px 1px 0 ${textOutlineColor},
              1px 1px 0 ${textOutlineColor}
            `,
            }}
          >
            {children}
          </div>
        ) : textOutline && outlineStyle === "advanced" ? (
          <>
            <span
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                color: textOutlineColor,
                zIndex: 0,
                WebkitTextStroke: `${textOutlineSize * 2}px ${textOutlineColor}`,
              }}
            >
              {children}
            </span>
            <span style={{ position: "relative", zIndex: 1 }}>{children}</span>
          </>
        ) : (
          children
        )}
      </div>
    );
  };

  return (
    <>
      {renderContent()}
      {position === "free" && isEditingPosition && (
        <MoveableWrapper
          targetRef={widgetRef}
          isEditing={isEditingPosition}
          scale={scale}
          rotation={rotation}
          x={offset.x}
          y={offset.y}
          onTransformEnd={handleTransformEnd}
        />
      )}
      {isEditingPosition && (
        <FloatingButton onClick={handleSave}>
          <Icon
            name="feather:check"
            style={{ marginRight: "8px", verticalAlign: "middle" }}
          />
          <FormattedMessage {...pluginMessages.freeMoveSave} />
        </FloatingButton>
      )}
    </>
  );
};

export default Widget;
