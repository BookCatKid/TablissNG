import "./Nba.sass";

import { type FC, useRef, useState } from "react";
import { FormattedMessage } from "react-intl";

import { db } from "../../../db/state";
import { useCachedEffect, usePageVisible } from "../../../hooks";
import { useValue } from "../../../lib/db/react";
import { getCurrentGames, getExpiry, readCache } from "./api";
import { getPeriod, PeriodLabel } from "./getPeriod";
import { messages } from "./messages";
import { defaultData, Game, GamePhase, Props, Team } from "./types";
import { useOverflowEdges } from "./useOverflowEdges";
import { getView, isInProgress } from "./view";

const PHASES_WITH_SCORE: GamePhase[] = [
  "live",
  "halftime",
  "endOfPeriod",
  "final",
];

const PeriodText: FC<{ label: PeriodLabel }> = ({ label }) => {
  switch (label.kind) {
    case "startTime":
      return <>{label.time}</>;
    case "quarter":
      return (
        <FormattedMessage
          {...messages.quarter}
          values={{ quarter: label.quarter, clock: label.clock }}
        />
      );
    case "overtime":
      return (
        <FormattedMessage
          {...messages.overtime}
          values={{ overtime: label.overtime, clock: label.clock }}
        />
      );
    case "endOfQuarter":
      return (
        <FormattedMessage
          {...messages.endOfQuarter}
          values={{ quarter: label.quarter }}
        />
      );
    case "endOfOvertime":
      return (
        <FormattedMessage
          {...messages.endOfOvertime}
          values={{ overtime: label.overtime }}
        />
      );
    case "halftime":
      return <FormattedMessage {...messages.halftime} />;
    case "final":
      return <FormattedMessage {...messages.final} />;
    case "other":
      return <>{label.text}</>;
  }
};

const Logo: FC<{ team: Team; show: boolean }> = ({ team, show }) =>
  show && team.logo ? <img className="icon" src={team.logo} alt="" /> : null;

const NbaGame: FC<{
  game: Game;
  displayLogo: boolean;
  timeZone: string | null;
}> = ({ game, displayLogo, timeZone }) => (
  <div className="nba-game">
    <div className="period">
      <PeriodText label={getPeriod(game, timeZone)} />
    </div>
    <div>
      <Logo team={game.home} show={displayLogo} />
    </div>
    <span className="teams">
      {game.home.abbreviation} - {game.away.abbreviation}
    </span>
    <div>
      <Logo team={game.away} show={displayLogo} />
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
  // Fade an edge with more games past it, so a game cut off by the height limit
  // reads as more to scroll to rather than a stray label.
  const listRef = useRef<HTMLDivElement>(null);
  const edges = useOverflowEdges(listRef);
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

  let className = "nba-container";
  if (edges.top) className += " fade-top";
  if (edges.bottom) className += " fade-bottom";

  return (
    <div ref={listRef} className={className}>
      {/* One child for useOverflowEdges to watch as the games change. */}
      <div>{content}</div>
    </div>
  );
};

export default Nba;
