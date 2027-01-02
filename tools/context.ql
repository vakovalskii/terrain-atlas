[out:json][timeout:170][bbox:55.355,37.340,55.527,37.645];
(
  way["highway"~"^(trunk|primary|secondary|tertiary|motorway|unclassified|residential|living_street|trunk_link|primary_link|secondary_link|tertiary_link)$"];
  way["railway"="rail"];
  way["waterway"~"^(river|canal|stream)$"];
  way["natural"~"^(water|wood|scrub|wetland|beach|sand|grassland)$"];
  way["landuse"~"^(forest|residential|meadow|industrial|commercial|grass|farmland|allotments|cemetery|orchard)$"];
  way["leisure"~"^(park|golf_course|pitch|garden|nature_reserve)$"];
  rel["natural"~"^(water|wood|wetland|scrub|grassland)$"];
  rel["landuse"~"^(forest|residential|industrial|meadow|farmland|allotments)$"];
  rel["leisure"~"^(park|golf_course)$"];
  node["place"~"^(city|town|village|hamlet|suburb|neighbourhood|quarter)$"];
  node["railway"~"^(station|halt)$"];
);
out geom;
