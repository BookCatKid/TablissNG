import { type FC, type JSX, useEffect, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { Data, defaultData, Props } from "./types";
import { BookmarkTreeNode } from "./types";

const BookmarksSettings: FC<Props> = ({ data = defaultData, setData }) => {
  const intl = useIntl();
  const [tree, setTree] = useState<BookmarkTreeNode>();
  const [hasPermission, setHasPermission] = useState<boolean>(true);

  useEffect(() => {
    const checkPermission = async () => {
      const granted = await browser.permissions.contains({
        permissions: ["bookmarks"],
      });
      setHasPermission(granted);
      if (granted) {
        const treeData = await browser.bookmarks.getTree();
        setTree(treeData[0]);
      }
    };
    checkPermission();
  }, []);

  if (!hasPermission) {
    return (
      <div className="BookmarksSettings">
        <p>
          <FormattedMessage
            id="plugins.bookmarks.permissionRequiredHelp"
            defaultMessage="Please enable the bookmarks permission in the widget first."
            description="Bookmarks widget permission instructions"
          />
        </p>
      </div>
    );
  }

  const items: JSX.Element[] = [];

  const descendTree = (tree: BookmarkTreeNode | undefined, pad: string) => {
    if (!tree || tree.url) {
      return;
    }

    items.push(
      <option
        key={tree.id}
        value={tree.id}
        selected={tree.id === data.rootBookmark}
        dangerouslySetInnerHTML={{
          __html: pad + (tree.title || tree.id),
        }}
      />,
    );

    if (tree.children) {
      for (const item of tree.children) {
        descendTree(item, pad + "&nbsp;&nbsp;&nbsp;");
      }
    }
  };

  descendTree(tree, "");

  return (
    <div className="BookmarksSettings">
      <label>
        <FormattedMessage
          id="plugins.bookmarks.rootFolder"
          defaultMessage="Root bookmark folder"
          description="Bookmarks widget setting"
        />
        <select
          onChange={(evt) =>
            setData({ ...data, rootBookmark: evt.target.value })
          }
        >
          {items}
        </select>
      </label>

      <label>
        <FormattedMessage
          id="plugins.bookmarks.navigationStyle"
          defaultMessage="Navigation style"
          description="Bookmarks widget setting"
        />
        <select
          value={data.navigationStyle}
          onChange={(evt) =>
            setData({
              ...data,
              navigationStyle: evt.target.value as
                | "drill-down"
                | "expand-collapse"
                | "auto-expanded"
                | "quick-links",
            })
          }
        >
          <option value="drill-down">
            <FormattedMessage
              id="plugins.bookmarks.style.drillDown"
              defaultMessage="Drill-down navigation"
              description="Bookmarks widget navigation option"
            />
          </option>
          <option value="expand-collapse">
            <FormattedMessage
              id="plugins.bookmarks.style.expandCollapse"
              defaultMessage="Expandable folders"
              description="Bookmarks widget navigation option"
            />
          </option>
          <option value="auto-expanded">
            <FormattedMessage
              id="plugins.bookmarks.style.autoExpanded"
              defaultMessage="Auto-expanded tree"
              description="Bookmarks widget navigation option"
            />
          </option>
          <option value="quick-links">
            <FormattedMessage
              id="plugins.bookmarks.style.quickLinks"
              defaultMessage="Quick links style"
              description="Bookmarks widget navigation option"
            />
          </option>
        </select>
      </label>

      {data.navigationStyle === "quick-links" && (
        <label>
          <FormattedMessage
            id="plugins.bookmarks.columns"
            defaultMessage="Columns"
            description="Bookmarks widget setting"
          />
          <input
            type="number"
            min="1"
            max="10"
            value={data.columns || 1}
            onChange={(evt) =>
              setData({ ...data, columns: parseInt(evt.target.value, 10) })
            }
          />
        </label>
      )}

      {data.navigationStyle === "expand-collapse" && (
        <label>
          <input
            type="checkbox"
            checked={data.rememberExpanded ?? true}
            onChange={(e) =>
              setData({ ...data, rememberExpanded: e.target.checked })
            }
          />
          <FormattedMessage
            id="plugins.bookmarks.rememberExpanded"
            defaultMessage="Remember expanded folders"
            description="Bookmarks widget setting"
          />
        </label>
      )}

      <label>
        <FormattedMessage
          id="plugins.bookmarks.maxWidth"
          defaultMessage="Maximum width (em)"
          description="Bookmarks widget setting"
        />
        <input
          type="number"
          value={data.maxWidth}
          onChange={(event) =>
            setData({ ...data, maxWidth: Number(event.target.value) })
          }
          min={1}
        />
      </label>

      <label>
        <FormattedMessage
          id="plugins.bookmarks.maxHeight"
          defaultMessage="Maximum height (em)"
          description="Bookmarks widget setting"
        />
        <input
          type="number"
          value={data.maxHeight}
          onChange={(event) =>
            setData({ ...data, maxHeight: Number(event.target.value) })
          }
          min={1}
        />
      </label>

      <label>
        <FormattedMessage
          id="plugins.bookmarks.iconSize"
          defaultMessage="Icon Size (px)"
          description="Bookmarks widget setting"
        />
        <input
          type="number"
          value={data.iconSize ?? 24}
          onChange={(event) =>
            setData({ ...data, iconSize: Number(event.target.value) })
          }
          min={1}
        />
      </label>

      <label>
        <input
          type="checkbox"
          checked={data.wrap}
          onChange={(event) => setData({ ...data, wrap: event.target.checked })}
        />
        <FormattedMessage
          id="plugins.bookmarks.wrapTitles"
          defaultMessage="Wrap long titles"
          description="Bookmarks widget setting"
        />
      </label>

      <hr />

      <label>
        <FormattedMessage
          id="plugins.bookmarks.iconProvider"
          defaultMessage="Icon Provider"
          description="Bookmarks widget setting"
        />
        <select
          value={data.iconProvider}
          onChange={(event) =>
            setData({
              ...data,
              iconProvider: event.target.value as Data["iconProvider"],
            })
          }
        >
          <option value="_default">
            <FormattedMessage
              id="plugins.bookmarks.iconProvider.default"
              defaultMessage="Default"
              description="Bookmarks widget setting"
            />
          </option>
          <optgroup
            label={intl.formatMessage({
              id: "plugins.bookmarks.iconProvider.websiteIcons",
              defaultMessage: "Website Icons",
              description: "Group of website icon providers for bookmarks",
            })}
          >
            <option value="_favicon_google">Google</option>
            <option value="_favicon_duckduckgo">DuckDuckGo</option>
            <option value="_favicon_favicone">Favicone</option>
          </optgroup>
        </select>
      </label>

      <label>
        <input
          type="checkbox"
          checked={data.shortNames}
          onChange={(event) =>
            setData({ ...data, shortNames: event.target.checked })
          }
        />
        <FormattedMessage
          id="plugins.bookmarks.shortNames"
          defaultMessage="Use short names"
          description="Bookmarks widget setting"
        />
      </label>

      {data.navigationStyle === "quick-links" && (
        <label>
          <input
            type="checkbox"
            checked={data.showNameUnderIcon}
            onChange={(event) =>
              setData({ ...data, showNameUnderIcon: event.target.checked })
            }
          />
          <FormattedMessage
            id="plugins.bookmarks.showNameUnderIcon"
            defaultMessage="Show name under icon"
            description="Bookmarks widget setting"
          />
        </label>
      )}

      <label>
        <FormattedMessage
          id="plugins.bookmarks.maxTextLength"
          defaultMessage="Maximum Text Length (Use -1 to hide, 0 for no limit)"
          description="Bookmarks widget setting"
        />
        <input
          type="number"
          min="-1"
          value={data.maxTextLength ?? 0}
          onChange={(event) =>
            setData({ ...data, maxTextLength: Number(event.target.value) })
          }
        />
      </label>
    </div>
  );
};

export default BookmarksSettings;
