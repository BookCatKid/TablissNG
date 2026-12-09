import "./NbaSettings.sass";

import { FC } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import ToggleSection from "../../../views/shared/ToggleSection";
import { messages } from "./messages";
import { TEAMS } from "./teams";
import { defaultData, Props } from "./types";

const NbaSettings: FC<Props> = ({ data = defaultData, setData }) => {
  const intl = useIntl();
  const teams = data.teams ?? [];

  const setTeam = (id: string, picked: boolean) =>
    setData({
      ...data,
      teams: picked
        ? [...teams.filter((team) => team !== id), id]
        : teams.filter((team) => team !== id),
    });

  return (
    <div className="NbaSettings">
      <label>
        <input
          type="checkbox"
          checked={data.displayLogo}
          onChange={(event) =>
            setData({ ...data, displayLogo: event.target.checked })
          }
        />{" "}
        <FormattedMessage
          id="plugins.nba.displayTeamLogo"
          defaultMessage="Display team logo"
          description="Display team logo title"
        />
      </label>

      <label>
        <input
          type="checkbox"
          checked={Boolean(data.onlyLive)}
          onChange={(event) =>
            setData({ ...data, onlyLive: event.target.checked })
          }
        />{" "}
        <FormattedMessage {...messages.onlyLive} />
      </label>

      <ToggleSection name={intl.formatMessage(messages.teamFilter)}>
        <p className="info">
          <FormattedMessage {...messages.teamFilterHint} />
        </p>
        {TEAMS.map((team) => (
          <label key={team.id}>
            <input
              type="checkbox"
              checked={teams.includes(team.id)}
              onChange={(event) => setTeam(team.id, event.target.checked)}
            />{" "}
            {team.name}
          </label>
        ))}
      </ToggleSection>
    </div>
  );
};

export default NbaSettings;
