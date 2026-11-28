# Spotify Tracks Dataset no Neo4j (Node.js + Cypher)

Projeto para importar o dataset [`maharshipandya/-spotify-tracks-dataset`](https://www.kaggle.com/datasets/maharshipandya/-spotify-tracks-dataset) no **Neo4j** usando **Node.js** e executar consultas **Cypher** sobre colaborações entre artistas, gêneros musicais e características das faixas.

## Modelo do Grafo

- **Nós**:
  - `(:Artist {name})`
  - `(:Track {track_id, name, album_name, popularity, energy, danceability, duration_ms, explicit, valence, tempo})`
  - `(:Genre {name})`
- **Relacionamentos**:
  - `(:Artist)-[:PERFORMED]->(:Track)`
  - `(:Track)-[:IN_GENRE]->(:Genre)`

> **Nota sobre o dataset**: no CSV original, uma mesma música (`track_id`) aparece repetida quando pertence a vários gêneros (`track_genre`), e múltiplos artistas vêm separados por `;`. O script de importação deduplica `:Track` por `track_id` e conecta todos os artistas e gêneros correspondentes sem inflar contagens.

## Pré-requisitos

- **Node.js 20+** (testado com v24)
- **Docker** (Docker Desktop / Docker Engine com Docker Compose)

## Como subir tudo com Docker (recomendado)

Com o Docker em execução, um único comando sobe o **Neo4j**, baixa/importa o dataset automaticamente (se o banco ainda estiver vazio) e inicia o **Frontend Web**:

```bash
docker compose up -d --build
```

- **Frontend Web**: `http://localhost:3000`
- **Neo4j Browser**: `http://localhost:7474` (usuário `neo4j`, senha `spotify123`)

Para acompanhar os logs da importação ou dos serviços:
```bash
docker compose logs -f importer web
```

Para executar o runner de consultas Cypher no terminal via container:
```bash
docker compose exec web npm run queries
```

## Passo a passo local (Node.js no host)

1. **Configurar variáveis de ambiente** (opcional — já existe um `.env` padrão para desenvolvimento local):
   ```bash
   cp .env.example .env
   ```

2. **Subir o Neo4j com Docker Compose**:
   ```bash
   docker compose up -d
   ```
   O Neo4j Browser ficará disponível em `http://localhost:7474` (usuário padrão: `neo4j`, senha padrão: `spotify123`).

3. **Instalar dependências Node.js**:
   ```bash
   npm install
   ```

4. **Baixar o dataset do Kaggle**:
   ```bash
   npm run download
   ```
   O arquivo será extraído em `data/dataset.csv`.

5. **Importar para o Neo4j**:
   ```bash
   npm run import
   ```

6. **Executar as consultas Cypher pelo terminal**:
   ```bash
   npm run queries
   ```

7. **Abrir o Frontend Web (opcional, recomendado)**:
   ```bash
   npm run web
   ```
   Acesse `http://localhost:3000` para explorar as 4 consultas, filtrar gêneros, buscar artistas com autocomplete e visualizar o grafo de descoberta de 2º grau.

## Consultas Cypher

Todas as consultas estão documentadas em [`cypher/queries.cypher`](cypher/queries.cypher) e o schema em [`cypher/01_schema_and_indexes.cypher`](cypher/01_schema_and_indexes.cypher):

1. **Maiores colaboradores**: artistas com maior número de faixas compartilhadas (`feat_tracks`) e parceiros distintos (`distinct_partners`).
2. **Ponte entre estilos**: artistas com faixas em 3 ou mais gêneros diferentes.
3. **Descoberta de artistas**: artistas que colaboraram com parceiros do artista informado (`$artistName`, ex.: `'Coldplay'` ou `'Anitta'`), mas nunca gravaram diretamente com ele.
4. **Playlist por energia**: faixas de um mesmo gênero (`$genre` ou agrupadas por gênero) com `popularity > 80` e `energy > 0.8`, ordenadas por `danceability DESC`.
