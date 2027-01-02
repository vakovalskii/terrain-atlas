[out:json][timeout:90];
(
 way["highway"~"^(service|track|pedestrian|cycleway|steps|footway|path)$"](around:5600,55.44085,37.49170);
);
out geom;
