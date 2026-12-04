export type DesignSystemSection = {
  id: string;
  number: string;
  title: string;
  lead: string;
};

export type DesignSystemNavGroup = {
  id: string;
  title: string;
  sections: DesignSystemSection[];
  collapsible?: boolean;
};

export type ColorToken = {
  // CSS custom property that holds the colour, e.g. "--primary-500".
  variable: string;
  name: string;
  // Tailwind utility or token name developers type, e.g. "bg-primary-500".
  usage: string;
  description?: string;
};

export type ColorGroup = {
  id: string;
  title: string;
  description: string;
  tokens: ColorToken[];
};
