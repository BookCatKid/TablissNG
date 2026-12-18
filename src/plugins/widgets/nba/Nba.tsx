import "./Nba.sass";

import { type FC, useRef, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { db } from "../../../db/state";
import { useCachedEffect, usePageVisible } from "../../../hooks";
import { useValue } from "../../../lib/db/react";
import { getCurrentGames, getExpiry, readCache } from "./api";
import { getPeriod } from "./getPeriod";
import { messages } from "./messages";
import { defaultData, Game, GamePhase, Props } from "./types";
import { getView, isInProgress } from "./view";

const PHASES_WITH_SCORE: GamePhase[] = [
  "live",
  "halftime",
  "endOfPeriod",
  "final",
];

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
        {PHASES_WITH_SCORE.includes(game.phase) ? (
          <span>
            {game.home.score} {game.away.score}
          </span>
        ) : null}
      </div>
    </div>
  );
};

const Nba: FC<Props> = ({
  cache: storedCache,
  data = defaultData,
  setCache,
  loader,
}) => {
  const timeZone = useValue(db, "timeZone");
  const cache = readCache(storedCache);
  const [failedAt, setFailedAt] = useState<number | null>(null);
  // A failed refresh keeps showing cached games, but never an unconfirmed
  // empty line: the cached list may be from another time.
  const view = getView(cache, data, failedAt !== null);
  // Refresh faster while a game the widget shows is being played.
  const live = view.kind === "games" && view.games.some(isInProgress);
  // Do not refresh in a tab nobody is looking at; once it is shown again, the
  // overdue refresh runs straight away.
  const visible = usePageVisible();
  // One refresh at a time. A second one, started when a settings change moves
  // the next refresh earlier, could finish first and then be overwritten by
  // the older one. The refresh in progress sets the next time anyway.
  const refreshingRef = useRef(false);

  useCachedEffect(
    () => {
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
  if (view.kind === "games") {
    content = view.games.map((game) => (
      <NbaGame
        key={game.id}
        game={game}
        displayLogo={data.displayLogo}
        timeZone={timeZone}
      />
    ));
  } else if (view.kind === "empty") {
    content = <FormattedMessage {...messages[view.message]} />;
  }

  return <div className="nba-container">{content}</div>;
};

export default Nba;
