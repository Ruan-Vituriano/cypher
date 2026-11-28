// Constraints de unicidade para evitar duplicacao de nos
CREATE CONSTRAINT artist_name_unique IF NOT EXISTS
FOR (a:Artist) REQUIRE a.name IS UNIQUE;

CREATE CONSTRAINT track_id_unique IF NOT EXISTS
FOR (t:Track) REQUIRE t.track_id IS UNIQUE;

CREATE CONSTRAINT genre_name_unique IF NOT EXISTS
FOR (g:Genre) REQUIRE g.name IS UNIQUE;

// Indices auxiliares para acelerar filtros e buscas por nome/metricas
CREATE INDEX track_popularity_idx IF NOT EXISTS
FOR (t:Track) ON (t.popularity);

CREATE INDEX track_energy_idx IF NOT EXISTS
FOR (t:Track) ON (t.energy);
