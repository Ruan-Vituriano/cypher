// ============================================================================
// 1. Maiores colaboradores
// Quais artistas tem o maior numero de parcerias (feats), ou seja, musicas
// compartilhadas com outros artistas?
// ============================================================================
// @query: q1_top_collaborators
MATCH (a:Artist)-[:PERFORMED]->(t:Track)<-[:PERFORMED]-(partner:Artist)
WHERE a <> partner
WITH a,
     count(DISTINCT t) AS feat_tracks,
     count(DISTINCT partner) AS distinct_partners
RETURN a.name AS artist,
       feat_tracks,
       distinct_partners
ORDER BY feat_tracks DESC, distinct_partners DESC, artist ASC
LIMIT 20;

// ============================================================================
// 2. Ponte entre estilos
// Encontre artistas que possuem musicas classificadas em 3 ou mais generos
// (Genre) diferentes.
// ============================================================================
// @query: q2_genre_bridges
MATCH (a:Artist)-[:PERFORMED]->(:Track)-[:IN_GENRE]->(g:Genre)
WITH a, collect(DISTINCT g.name) AS genres
WHERE size(genres) >= 3
RETURN a.name AS artist,
       size(genres) AS genre_count,
       genres
ORDER BY genre_count DESC, artist ASC
LIMIT 25;

// ============================================================================
// 3. Descoberta de artistas
// Dado um artista (ex.: Anitta ou Coldplay), encontre artistas que colaboraram
// com os parceiros musicais dele, mas nunca gravaram uma faixa diretamente
// com ele.
// Parametro no Neo4j Browser: :param artistName => 'Coldplay'
// ============================================================================
// @query: q3_artist_discovery
MATCH (target:Artist {name: $artistName})-[:PERFORMED]->(:Track)<-[:PERFORMED]-(partner:Artist)
WHERE partner <> target
WITH DISTINCT target, partner
MATCH (partner)-[:PERFORMED]->(collabTrack:Track)<-[:PERFORMED]-(foaf:Artist)
WHERE foaf <> partner
  AND foaf <> target
  AND NOT (target)-[:PERFORMED]->(:Track)<-[:PERFORMED]-(foaf)
RETURN foaf.name AS recommended_artist,
       count(DISTINCT partner) AS shared_partners_count,
       collect(DISTINCT partner.name)[0..5] AS via_partners,
       count(DISTINCT collabTrack) AS partner_collab_tracks
ORDER BY shared_partners_count DESC, partner_collab_tracks DESC, recommended_artist ASC
LIMIT 20;

// ============================================================================
// 4A. Playlist por energia (parametrizada por genero)
// Encontre musicas de um mesmo genero que tenham alta popularidade (> 80) e
// alta energia (> 0.8), ordenando pelas mais dancantes.
// Parametro no Neo4j Browser: :param genre => 'pop'
// ============================================================================
// @query: q4_playlist_by_genre
MATCH (t:Track)-[:IN_GENRE]->(g:Genre {name: $genre})
WHERE t.popularity > 80 AND t.energy > 0.8
OPTIONAL MATCH (a:Artist)-[:PERFORMED]->(t)
RETURN g.name AS genre,
       t.track_id AS track_id,
       t.name AS track_name,
       collect(DISTINCT a.name) AS artists,
       t.popularity AS popularity,
       t.energy AS energy,
       t.danceability AS danceability
ORDER BY t.danceability DESC, t.popularity DESC
LIMIT 30;

// ============================================================================
// 4B. Playlist por energia (agrupada por genero)
// Lista cada genero com musicas que atendem popularidade > 80 e energia > 0.8,
// ordenando as faixas dentro de cada genero pelas mais dancantes.
// ============================================================================
// @query: q4_playlist_grouped_by_genre
MATCH (t:Track)-[:IN_GENRE]->(g:Genre)
WHERE t.popularity > 80 AND t.energy > 0.8
OPTIONAL MATCH (a:Artist)-[:PERFORMED]->(t)
WITH g, t, collect(DISTINCT a.name) AS artists
ORDER BY g.name ASC, t.danceability DESC, t.popularity DESC
RETURN g.name AS genre,
       count(t) AS matching_tracks_count,
       collect({
         track_name: t.name,
         artists: artists,
         popularity: t.popularity,
         energy: t.energy,
         danceability: t.danceability
       })[0..10] AS top_danceable_tracks
ORDER BY matching_tracks_count DESC, genre ASC;
