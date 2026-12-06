import "./Nba.sass";

import { type FC, useState } from "react";
import { FormattedMessage } from "react-intl";

import { db } from "../../../db/state";
import { useCachedEffect } from "../../../hooks";
import { useValue } from "../../../lib/db/react";
import { getCurrentGames, getExpiry, readCache } from "./api";
import { getPeriod, PeriodLabel } from "./getPeriod";
import { messages } from "./messages";
import { defaultData, Game, GamePhase, Props, Team } from "./types";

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

  useCachedEffect(
    () => {
      getCurrentGames(loader)
        .then((next) => {
          setCache(next);
          setFailedAt(null);
        })
        .catch(() => setFailedAt(Date.now()));
    },
    getExpiry(cache, failedAt),
    [],
  );

  // A failed refresh keeps showing cached games, but never an unconfirmed
  // "No games today": the cached empty list may be from another day.
  let content;
  if (!cache || cache.games.length === 0) {
    if (failedAt) {
      content = <FormattedMessage {...messages.loadFailed} />;
    } else {
      content = cache ? <FormattedMessage {...messages.noGames} /> : null;
    }
  } else {
    content = cache.games.map((game) => (
      <NbaGame
        key={game.id}
        game={game}
        displayLogo={data.displayLogo}
        timeZone={timeZone}
      />
    ));
  }

  return <div className="nba-container">{content}</div>;
};

export default Nba;
