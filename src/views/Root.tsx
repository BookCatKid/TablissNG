import { type FC, StrictMode } from "react";

import TimeProvider from "../contexts/time";
import UiProvider from "../contexts/ui";
import IntlProvider from "../locales/IntlProvider";
import App from "./App";

const Root: FC = () => (
  <StrictMode>
    <UiProvider>
      <IntlProvider>
        <TimeProvider>
          <App />
        </TimeProvider>
      </IntlProvider>
    </UiProvider>
  </StrictMode>
);

export default Root;
