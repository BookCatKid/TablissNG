import "./Nba.sass";

import { type FC, useLayoutEffect, useRef, useState } from "react";
import { FormattedMessage, type MessageDescriptor, useIntl } from "react-intl";

import { db } from "../../../db/state";
import { useCachedEffect, usePageVisible } from "../../../hooks";
import { useValue } from "../../../lib/db/react";
import { getCurrentGames, getExpiry } from "./api";
import { getPeriod } from "./getPeriod";
import { messages } from "./messages";
import { defaultData, Game, Props } from "./types";

function isInProgress({ phase }: Game) {
  return phase === "live" || phase === "halftime" || phase === "endOfPeriod";
}

const NbaGame: FC<{
  game: Game;
  displayLogo: boolean;
  timeZone: string | null;
}> = ({ game, displayLogo, timeZone }) => {
  const intl = useIntl();
  return (
    <div className="nba-game">
      <div className="period">{getPeriod(game, timeZone, intl)}</div>
      <div>
        {displayLogo && game.home.logo && (
          <img className="icon" src={game.home.logo} alt="" />
        )}
      </div>
      <span className="teams">
        {game.home.abbreviation} - {game.away.abbreviation}
      </span>
      <div>
        {displayLogo && game.away.logo && (
          <img className="icon" src={game.away.logo} alt="" />
        )}
      </div>
      <div className="score">
        {isInProgress(game) || game.phase === "final" ? (
          <span>
            {game.home.score} {game.away.score}
          </span>
        ) : null}
      </div>
    </div>
  );
};

const Nba: FC<Props> = ({ cache, data = defaultData, setCache, loader }) => {
  const timeZone = useValue(db, "timeZone");
  const [failedAt, setFailedAt] = useState<number | null>(null);
  const visible = usePageVisible();
  const refreshingRef = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const list = listRef.current!;
    const update = () => {
      const { scrollTop, scrollHeight, clientHeight } = list;
      list.classList.toggle("fade-top", scrollTop > 1);
      list.classList.toggle(
        "fade-bottom",
        scrollHeight - clientHeight - scrollTop > 1,
      );
    };
    const observer = new ResizeObserver(update);
    observer.observe(list);
    observer.observe(list.firstElementChild!);
    list.addEventListener("scroll", update);
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", update);
    };
  }, []);

  const { teams, onlyLive } = data;
  const games = (cache?.games ?? []).filter(
    (game) =>
      (!teams.length ||
        teams.includes(game.home.id) ||
        teams.includes(game.away.id)) &&
      (!onlyLive || isInProgress(game)),
  );
  const live = games.some(isInProgress);

  useCachedEffect(
    () => {
      // Changing filters can trigger a refresh while the previous request is pending.
      if (refreshingRef.current) return;
      refreshingRef.current = true;
      getCurrentGames(loader)
        .then((next) => {
          setCache(next);
          setFailedAt(null);
        })
        .catch((error: unknown) => {
          console.warn("Couldn't load NBA scores:", error);
          setFailedAt(Date.now());
        })
        .finally(() => {
          refreshingRef.current = false;
        });
    },
    visible ? getExpiry(cache, failedAt, live) : Infinity,
    [],
  );

  let content;
  if (games.length) {
    content = games.map((game) => (
      <NbaGame
        key={game.id}
        game={game}
        displayLogo={data.displayLogo}
        timeZone={timeZone}
      />
    ));
  } else if (failedAt !== null) {
    // A stale empty list cannot confirm that there are no games today.
    content = <FormattedMessage {...messages.loadFailed} />;
  } else if (cache) {
    let message: MessageDescriptor = messages.noGames;
    if (cache.games.length && teams.length) {
      message = onlyLive ? messages.noLiveTeamGames : messages.noTeamGames;
    } else if (cache.games.length && onlyLive) {
      message = messages.noLiveGames;
    }
    content = <FormattedMessage {...message} />;
  }

  return (
    <div className="nba-container" ref={listRef}>
      <div>{content}</div>
    </div>
  );
};

export default Nba;
