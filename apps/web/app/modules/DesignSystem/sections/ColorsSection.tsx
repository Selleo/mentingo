import { ColorSwatch } from "../components/ColorSwatch";
import { GroupHeader } from "../components/SectionHeader";
import { COLOR_GROUPS, COLOR_VARIABLES } from "../designSystem.colors";
import { useCssVariables } from "../hooks/useCssVariables";

export const ColorsSection = () => {
  const values = useCssVariables(COLOR_VARIABLES);

  return (
    <div className="flex flex-col gap-y-mds-64">
      {COLOR_GROUPS.map((group) => (
        <section
          key={group.id}
          aria-labelledby={`kolory-${group.id}`}
          className="flex flex-col gap-y-mds-24"
        >
          <GroupHeader
            id={`kolory-${group.id}`}
            heading={group.title}
            description={group.description}
          />
          <ul className="grid grid-cols-1 gap-mds-16 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {group.tokens.map((token) => (
              <ColorSwatch key={token.variable} token={token} value={values[token.variable]} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};
