[out:json][timeout:90][bbox:55.355,37.340,55.527,37.645];
(
 nwr["shop"~"^(supermarket|convenience|grocery)$"];
 nwr["amenity"~"^(school|kindergarten|pharmacy|clinic|hospital)$"];
 nwr["highway"="bus_stop"];
 nwr["railway"~"^(station|halt)$"];
);
out center;
