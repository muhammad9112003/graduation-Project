$ErrorActionPreference = "Stop"

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$outDocx = Join-Path $PSScriptRoot "Arabic_Movie_Recommender_ML_Full_Explanation_With_Code_Screenshots.docx"
$workDir = Join-Path $PSScriptRoot "_docx_build"

if (Test-Path -LiteralPath $workDir) {
  Remove-Item -LiteralPath $workDir -Recurse -Force
}
New-Item -ItemType Directory -Path $workDir | Out-Null
New-Item -ItemType Directory -Path (Join-Path $workDir "_rels") | Out-Null
New-Item -ItemType Directory -Path (Join-Path $workDir "docProps") | Out-Null
New-Item -ItemType Directory -Path (Join-Path $workDir "word") | Out-Null
New-Item -ItemType Directory -Path (Join-Path $workDir "word\_rels") | Out-Null
New-Item -ItemType Directory -Path (Join-Path $workDir "word\media") | Out-Null

$script:imageCounter = 0
$script:imageRels = @()

function X([object]$Text) {
  return [System.Security.SecurityElement]::Escape([string]$Text)
}

function RunXml([string]$Text, [string]$Style = "") {
  $preserve = ""
  if ($Text.StartsWith(" ") -or $Text.EndsWith(" ") -or $Text.Contains("  ")) {
    $preserve = ' xml:space="preserve"'
  }
  $rPr = ""
  if ($Style -eq "Bold") { $rPr = "<w:rPr><w:b/></w:rPr>" }
  elseif ($Style -eq "Italic") { $rPr = "<w:rPr><w:i/></w:rPr>" }
  elseif ($Style -eq "Code") { $rPr = "<w:rPr><w:rFonts w:ascii=`"Consolas`" w:hAnsi=`"Consolas`"/><w:sz w:val=`"18`"/></w:rPr>" }
  return "<w:r>$rPr<w:t$preserve>$(X $Text)</w:t></w:r>"
}

function P([string]$Text, [string]$Style = "Normal") {
  $styleXml = if ($Style -ne "Normal") { "<w:pPr><w:pStyle w:val=`"$Style`"/></w:pPr>" } else { "" }
  return "<w:p>$styleXml$(RunXml $Text)</w:p>"
}

function H1([string]$Text) { return P $Text "Heading1" }
function H2([string]$Text) { return P $Text "Heading2" }
function H3([string]$Text) { return P $Text "Heading3" }

function Bullet([string]$Text) {
  return "<w:p><w:pPr><w:numPr><w:ilvl w:val=`"0`"/><w:numId w:val=`"1`"/></w:numPr></w:pPr>$(RunXml $Text)</w:p>"
}

function Numbered([string]$Text) {
  return "<w:p><w:pPr><w:numPr><w:ilvl w:val=`"0`"/><w:numId w:val=`"2`"/></w:numPr></w:pPr>$(RunXml $Text)</w:p>"
}

function CodeBlock([string]$Code) {
  $lines = $Code -split "`r?`n"
  $xml = @()
  foreach ($line in $lines) {
    $xml += "<w:p><w:pPr><w:pStyle w:val=`"CodeBlock`"/></w:pPr>$(RunXml $line "Code")</w:p>"
  }
  return ($xml -join "`n")
}

function TableXml([string[]]$Headers, [object[]]$Rows, [int[]]$Widths) {
  $grid = ($Widths | ForEach-Object { "<w:gridCol w:w=`"$_`"/>" }) -join ""
  $tbl = @()
  $tbl += "<w:tbl><w:tblPr><w:tblStyle w:val=`"TableGrid`"/><w:tblW w:w=`"9360`" w:type=`"dxa`"/><w:tblInd w:w=`"120`" w:type=`"dxa`"/><w:tblBorders><w:top w:val=`"single`" w:sz=`"4`" w:space=`"0`" w:color=`"D9E2F3`"/><w:left w:val=`"single`" w:sz=`"4`" w:space=`"0`" w:color=`"D9E2F3`"/><w:bottom w:val=`"single`" w:sz=`"4`" w:space=`"0`" w:color=`"D9E2F3`"/><w:right w:val=`"single`" w:sz=`"4`" w:space=`"0`" w:color=`"D9E2F3`"/><w:insideH w:val=`"single`" w:sz=`"4`" w:space=`"0`" w:color=`"D9E2F3`"/><w:insideV w:val=`"single`" w:sz=`"4`" w:space=`"0`" w:color=`"D9E2F3`"/></w:tblBorders><w:tblCellMar><w:top w:w=`"80`" w:type=`"dxa`"/><w:left w:w=`"120`" w:type=`"dxa`"/><w:bottom w:w=`"80`" w:type=`"dxa`"/><w:right w:w=`"120`" w:type=`"dxa`"/></w:tblCellMar></w:tblPr><w:tblGrid>$grid</w:tblGrid>"
  $tbl += "<w:tr><w:trPr><w:tblHeader/></w:trPr>"
  for ($i = 0; $i -lt $Headers.Count; $i++) {
    $tbl += "<w:tc><w:tcPr><w:tcW w:w=`"$($Widths[$i])`" w:type=`"dxa`"/><w:shd w:fill=`"E8EEF5`"/></w:tcPr><w:p><w:pPr><w:pStyle w:val=`"TableText`"/></w:pPr>$(RunXml $Headers[$i] "Bold")</w:p></w:tc>"
  }
  $tbl += "</w:tr>"
  foreach ($row in $Rows) {
    $tbl += "<w:tr>"
    for ($i = 0; $i -lt $Headers.Count; $i++) {
      $cell = [string]$row[$i]
      $tbl += "<w:tc><w:tcPr><w:tcW w:w=`"$($Widths[$i])`" w:type=`"dxa`"/></w:tcPr><w:p><w:pPr><w:pStyle w:val=`"TableText`"/></w:pPr>$(RunXml $cell)</w:p></w:tc>"
    }
    $tbl += "</w:tr>"
  }
  $tbl += "</w:tbl>"
  return ($tbl -join "`n")
}

function ImageBlock([string]$ScreenshotFile) {
  $script:imageCounter += 1
  $rid = "rIdImage$($script:imageCounter)"
  $mediaName = "image$($script:imageCounter).png"
  $source = Join-Path (Join-Path $PSScriptRoot "ml_code_screenshots") $ScreenshotFile
  $target = Join-Path (Join-Path $workDir "word\media") $mediaName
  Copy-Item -LiteralPath $source -Destination $target -Force

  Add-Type -AssemblyName System.Drawing
  $img = [System.Drawing.Image]::FromFile($source)
  $pxW = [double]$img.Width
  $pxH = [double]$img.Height
  $img.Dispose()

  $emuPerInch = 914400.0
  $maxW = 6.3 * $emuPerInch
  $maxH = 8.4 * $emuPerInch
  $nativeW = ($pxW / 144.0) * $emuPerInch
  $nativeH = ($pxH / 144.0) * $emuPerInch
  $scale = [Math]::Min($maxW / $nativeW, $maxH / $nativeH)
  if ($scale -gt 1.0) { $scale = 1.0 }
  $cx = [int][Math]::Round($nativeW * $scale)
  $cy = [int][Math]::Round($nativeH * $scale)

  $script:imageRels += "<Relationship Id=`"$rid`" Type=`"http://schemas.openxmlformats.org/officeDocument/2006/relationships/image`" Target=`"media/$mediaName`"/>"

  return @"
<w:p>
  <w:pPr><w:spacing w:before="80" w:after="120"/></w:pPr>
  <w:r>
    <w:drawing>
      <wp:inline distT="0" distB="0" distL="0" distR="0">
        <wp:extent cx="$cx" cy="$cy"/>
        <wp:effectExtent l="0" t="0" r="0" b="0"/>
        <wp:docPr id="$($script:imageCounter)" name="$(X $ScreenshotFile)"/>
        <wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>
        <a:graphic>
          <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
            <pic:pic>
              <pic:nvPicPr><pic:cNvPr id="$($script:imageCounter)" name="$(X $ScreenshotFile)"/><pic:cNvPicPr/></pic:nvPicPr>
              <pic:blipFill><a:blip r:embed="$rid"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
              <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="$cx" cy="$cy"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
            </pic:pic>
          </a:graphicData>
        </a:graphic>
      </wp:inline>
    </w:drawing>
  </w:r>
</w:p>
"@
}

function ReadSnippet([string]$RelativePath, [int]$Start, [int]$Count) {
  $path = Join-Path $repoRoot $RelativePath
  $lines = Get-Content -Path $path
  return (($lines | Select-Object -Skip ($Start - 1) -First $Count) -join "`n")
}

$config = Get-Content -Path (Join-Path $repoRoot "training\models\config.json") -Raw | ConvertFrom-Json
$csvRows = (Import-Csv -Path (Join-Path $repoRoot "training\arabic_movies_clean.csv")).Count
$artifactRows = Get-ChildItem -Path (Join-Path $repoRoot "training\models") | Sort-Object Name | ForEach-Object {
  @($_.Name, ("{0:N2} MB" -f ($_.Length / 1MB)), $_.LastWriteTime.ToString("yyyy-MM-dd HH:mm"))
}

$body = @()
$body += "<w:p><w:pPr><w:pStyle w:val=`"Title`"/></w:pPr>$(RunXml "Arabic Movie Recommendation System - Full Machine Learning Explanation")</w:p>"
$body += P "Repository: graduation-Project-main | Generated for the graduation project machine learning documentation." "Subtitle"
$body += P "This Word file documents every ML-related folder and flow in the project: data, preprocessing, feature engineering, training, evaluation, saved artifacts, Django inference, ranking, API exposure, and frontend consumption."

$body += H1 "1. Executive Summary"
$body += P "The project uses a supervised pair-similarity recommendation model for Arabic movies. It starts from a cleaned CSV dataset, builds Arabic content features using genres, actors, country, title tokens, and plot words, converts that text into TF-IDF features, compresses them into dense SVD embeddings, then trains a RandomForest classifier to decide whether two movies are similar."
$body += Bullet "Main model type: $($config.model_type)."
$body += Bullet "Algorithm label: $($config.algorithm)."
$body += Bullet "Saved movie count used by the deployed model: $($config.n_movies)."
$body += Bullet "Raw CSV row count: $csvRows."
$body += Bullet "Embedding dimension: $($config.embedding_dim)."
$body += Bullet ("Classifier accuracy: {0:P2}; precision: {1:P2}; recall: {2:P2}; F1: {3:P2}." -f $config.metrics.accuracy, $config.metrics.precision, $config.metrics.recall, $config.metrics.f1)
$body += Bullet ("Held-out recommendation Precision@{0}: {1:P2}; average top-1 similarity score: {2:N4}." -f $config.metrics.test.top_k, $config.metrics.test.precision_at_k, $config.metrics.test.avg_top1_similarity_score)

$body += H1 "2. ML File And Folder Map"
$body += TableXml @("Path", "Role", "What it contains") @(
  @("training/arabic_movies_clean.csv", "Dataset", "The cleaned movie source table: Arabic/English titles, posters, dates, country, Arabic/English genres, rating, vote count, plot, actors, weighted rating, and TMDB poster URL."),
  @("training/ml_core.py", "Core ML library", "Shared preprocessing, TF-IDF, SVD embeddings, pair generation, RandomForest training, metrics, artifact saving, and test evaluation."),
  @("training/train.py", "Training entry point", "Runs the complete training pipeline: load data, split train/test, fit features on train only, build pairs, train classifier, evaluate, and save artifacts."),
  @("training/models/", "Saved model artifacts", "Production artifacts loaded by Django: metadata parquet, embeddings, model pickle, TF-IDF vectorizer, SVD model, title index, and config/metrics."),
  @("recommender/services/ml_inference.py", "Runtime scoring", "Builds query-vs-all pair features and returns RandomForest similarity probabilities."),
  @("recommender/services/ranking.py", "Post-ranking", "Blends ML similarity with rating/vote quality and diversifies results using MMR over genre overlap."),
  @("recommender/views.py", "Django recommender engine", "Loads artifacts, normalizes Arabic text, matches movie/actor/genre/country/year/rating queries, calls ML inference, and formats results."),
  @("recommender/http_api.py", "JSON API layer", "Exposes recommendation, taste profile, trending, health, movie details, comments, and ratings endpoints for the React frontend."),
  @("frontend/src/lib/api.ts", "Frontend API client", "Sends recommendation/taste/trending/movie requests and receives model outputs."),
  @("frontend/src/pages/*.tsx", "Frontend ML consumers", "Search, movie detail, movies hub, and watch-later pages display recommendations and model-derived movie cards.")
) @(2600, 1700, 5060)

$body += H1 "3. Dataset"
$body += P "The dataset file is training/arabic_movies_clean.csv. It contains $csvRows rows before training filters are applied. The current header is:"
$body += CodeBlock "id,name_eg,name_ar,poster_url,date,country,genres_eg,genres_ar,rate,rate_count,plot,actors_eg,actors_ar,weighted_rating,new_poster_url"
$body += P "Important fields used by the model:"
$body += Bullet "name_ar becomes the deployed Arabic title field."
$body += Bullet "name_eg is used as an English/search title when available."
$body += Bullet "genres_ar, actors_ar, country, name_ar, and plot are converted into the model's content soup."
$body += Bullet "rate and rate_count become vote_average and vote_count; they are also used later in hybrid ranking quality."
$body += Bullet "poster_url and new_poster_url are not ML features, but they are preserved for UI output."

$body += H1 "4. Training Pipeline"
$body += Numbered "Load the CSV and normalize missing values."
$body += Numbered "Convert rating and vote count into numeric fields."
$body += Numbered "Prepare Arabic lists for genres, country, and actors."
$body += Numbered "Clean Arabic-only overview and title text."
$body += Numbered "Create a weighted content soup: genres x3, actors x2, country x2, title tokens x2, overview words x2."
$body += Numbered "Filter rows by vote-count quality threshold and remove weak/empty soups."
$body += Numbered "Drop duplicate titles."
$body += Numbered "Split data into train and test before fitting TF-IDF/SVD to reduce leakage."
$body += Numbered "Fit TF-IDF on the training soup using unigrams and bigrams."
$body += Numbered "Reduce TF-IDF vectors into dense SVD embeddings."
$body += Numbered "Create positive and negative movie pairs."
$body += Numbered "Train a balanced RandomForest classifier."
$body += Numbered "Evaluate classifier metrics and recommendation Precision@K."
$body += Numbered "Save model artifacts for Django runtime."

$body += H1 "5. Feature Engineering"
$body += P "The main feature is the soup text. It is not a plain concatenation: the project intentionally repeats stronger identity signals. Genres are repeated 3 times, actors 2 times, country 2 times, title tokens 2 times, and plot words 2 times. This makes the TF-IDF representation care more about genre and cast than a single long plot paragraph."
$body += P "TF-IDF parameters: analyzer=word, ngram_range=(1,2), max_features=8000, min_df=2, sublinear_tf=True."
$body += P "SVD parameters: requested n_components=128, random_state=42. The implementation safely reduces the component count if the matrix has fewer rows/features."
$body += P "Pair features are built as [embedding_i, embedding_j, absolute_difference]. This lets the classifier see both movies independently and the distance pattern between them."

$body += H1 "6. Model Architecture"
$body += P "The final supervised classifier is RandomForestClassifier with 120 trees, max_depth=20, min_samples_leaf=2, class_weight='balanced', n_jobs=-1, and random_state=42. It predicts whether a movie pair is similar."
$body += P "Positive labels are synthetic but structured: for each movie, the top-K cosine neighbors in embedding space are labeled as similar. Random non-neighbor movies are used as negative examples. This creates a supervised layer on top of content similarity."

$body += H1 "7. Accuracy And Evaluation"
$body += TableXml @("Metric", "Value", "Meaning") @(
  @("Accuracy", ("{0:P2}" -f $config.metrics.accuracy), "Share of held-out pair labels predicted correctly by the RandomForest classifier."),
  @("Precision", ("{0:P2}" -f $config.metrics.precision), "Of pairs predicted similar, how many were labeled similar."),
  @("Recall", ("{0:P2}" -f $config.metrics.recall), "Of labeled-similar pairs, how many the model recovered."),
  @("F1", ("{0:P2}" -f $config.metrics.f1), "Balanced harmonic mean of precision and recall."),
  @("Precision@10", ("{0:P2}" -f $config.metrics.test.precision_at_k), "Held-out recommendation quality: percentage of top-10 recommendations sharing at least one genre with each unseen test movie."),
  @("Avg top-1 similarity", ("{0:N4}" -f $config.metrics.test.avg_top1_similarity_score), "Average model confidence for the best recommendation on unseen movies.")
) @(1900, 1500, 5960)
$body += P "Important caveat: the classifier labels are derived from cosine neighbors, not from human feedback. The metrics show consistency with the designed similarity target, while Precision@K adds a practical genre-overlap check on unseen movies."

$body += H1 "8. Saved Artifacts"
$body += TableXml @("Artifact", "Size", "Last written") $artifactRows @(3900, 1700, 3760)
$body += P "The deployed Django app reads these artifacts from MODEL_DIR. If the embeddings or recommendation_model.pkl file is missing, the app raises an error asking to run: cd training && python train.py."

$body += H1 "9. Runtime Recommendation Flow"
$body += Numbered "Django starts and initializes MovieRecommender."
$body += Numbered "The recommender loads movie_metadata.parquet, movie_embeddings.npy, recommendation_model.pkl, title_to_idx.json, and config.json."
$body += Numbered "It builds normalized Arabic title maps, actor aliases, country maps, title details, and in-memory filter rows."
$body += Numbered "When a query arrives, it extracts possible genres, title, actors, country, year, and minimum rating."
$body += Numbered "If a known title is found, it scores that movie against all saved embeddings using the RandomForest probability of similarity."
$body += Numbered "Candidate results can still be filtered by actor, genre, country, year, and rating."
$body += Numbered "The ranking layer blends similarity with rating and vote count, then applies MMR-style diversification so results are relevant but not repetitive."
$body += Numbered "If no title is found, the app falls back to actor-only, genre-only, country-only, year-only, rating-only, or text-search behavior."

$body += H1 "10. Search Understanding"
$body += P "The project is built for Arabic movie search. It normalizes Arabic spelling variants: Alef forms are unified, Alef Maksura becomes Yeh, Teh Marbuta becomes Heh, diacritics are removed, punctuation is removed, and whitespace is collapsed. This makes searches more forgiving."
$body += P "The query parser can understand: movie titles, actors, Arabic/English genre synonyms, countries, years from 1900s/2000s, and rating expressions such as 'rating 8' or '8/10'."

$body += H1 "11. Ranking And Diversification"
$body += P "The ML model produces similarity probabilities. The ranking helper then computes a hybrid quality score: similarity multiplied by small boosts from rating and log vote count. This avoids recommending only similar but very low-quality or barely-rated movies."
$body += P "After sorting, Maximal Marginal Relevance is applied with lambda_relevance=0.72. Relevance stays dominant, but genre redundancy is penalized so the list has controlled variety."

$body += H1 "12. API And Frontend Integration"
$body += TableXml @("Endpoint / Frontend", "Machine-learning role") @(
  @("POST /api/recommend/", "Receives query and limit, requires auth, calls rec.get_recommendations(), returns recommendations."),
  @("POST /api/taste-profile/", "Turns quiz answers into genre/country/era/rating signals, picks a seed movie, then uses the same recommender."),
  @("GET /api/trending/", "Not ML similarity; ranks rows by rating/votes/year for top or new movies."),
  @("GET /api/health/", "Reports model_loaded, movies_loaded, model_type, accuracy, and F1."),
  @("GET /api/movie/", "Uses the recommender's lookup/details layer, not pair scoring."),
  @("frontend/src/lib/api.ts", "Defines recommendRequest, tasteProfileRequest, trendingMoviesRequest, movieDetailRequest."),
  @("SearchResultsPage / MovieDetailPage / MoviesShowsPage", "Render recommendations, related movies, taste-profile movies, and trending rows.")
) @(3200, 6160)

$body += H1 "13. Important Code With English Explanation"

$body += H2 "13.1 Arabic Text Cleaning"
$body += ImageBlock "13_01_Arabic_Text_Cleaning.png"
$body += P "English explanation: This function keeps only Arabic letters and whitespace, removes everything else, collapses repeated whitespace, and returns clean Arabic text. It protects TF-IDF from noisy punctuation, URLs, and non-Arabic fragments."

$body += H2 "13.2 Dataset Preparation And Weighted Soup"
$body += ImageBlock "13_02_Dataset_Preparation_And_Weighted_Soup.png"
$body += P "English explanation: This function reads the CSV, converts rating/vote fields to numeric values, maps the original columns into the model's expected schema, splits genres/country/actors into clean token lists, filters low-quality records, creates the weighted soup, removes weak rows, and drops duplicate titles."

$body += H2 "13.3 TF-IDF Vectorization"
$body += ImageBlock "13_03_TF_IDF_Vectorization.png"
$body += P "English explanation: TF-IDF converts each movie soup into a sparse numeric vector. Unigrams and bigrams capture individual words and two-word phrases. max_features limits the vocabulary to the strongest 8000 terms, and sublinear_tf reduces the effect of repeated terms."

$body += H2 "13.4 SVD Embeddings"
$body += ImageBlock "13_04_SVD_Embeddings.png"
$body += P "English explanation: TruncatedSVD compresses sparse TF-IDF vectors into dense embeddings. These embeddings are easier for pairwise ML scoring and reduce noise while preserving the main latent content dimensions."

$body += H2 "13.5 Pair Feature Construction"
$body += ImageBlock "13_05_Pair_Feature_Construction.png"
$body += P "English explanation: For every movie pair, the model receives the first embedding, the second embedding, and their absolute difference. This gives the classifier both item context and direct distance information."

$body += H2 "13.6 Training Pair Generation"
$body += ImageBlock "13_06_Training_Pair_Generation.png"
$body += P "English explanation: The function computes cosine similarity between embeddings. For each movie, top cosine neighbors become positive examples, while random non-neighbors become negative examples. This transforms recommendation into supervised binary pair classification."

$body += H2 "13.7 RandomForest Training And Metrics"
$body += ImageBlock "13_07_RandomForest_Training_And_Metrics.png"
$body += P "English explanation: The classifier is trained on a stratified train/test split of pair examples. It uses balanced class weights and fixed random state. After fitting, it reports accuracy, precision, recall, and F1 on held-out pair examples."

$body += H2 "13.8 Runtime Similarity Scoring"
$body += ImageBlock "13_08_Runtime_Similarity_Scoring.png"
$body += P "English explanation: At runtime, the selected movie embedding is paired with every movie embedding. The RandomForest probability for class 1 becomes the similarity score. The query movie itself is forced to -1 so it does not recommend itself."

$body += H2 "13.9 Artifact Saving"
$body += ImageBlock "13_09_Artifact_Saving.png"
$body += P "English explanation: This function writes every production artifact: metadata parquet, embeddings numpy array, TF-IDF vectorizer, SVD model, RandomForest model, title index, and config/metrics. Django depends on these files to run recommendations."

$body += H2 "13.10 Held-out Recommendation Evaluation"
$body += ImageBlock "13_10_Held_out_Recommendation_Evaluation.png"
$body += P "English explanation: This test evaluates unseen movies without refitting TF-IDF or SVD. Each test movie is transformed by the already-fitted train vectorizer/SVD, scored against train movies, and judged by genre-overlap Precision@K."

$body += H2 "13.11 Model Loading In Django"
$body += ImageBlock "13_11_Model_Loading_In_Django.png"
$body += P "English explanation: The Django recommender loads all saved artifacts, reads config metrics, builds title indexes, actor aliases, country indexes, and CSV-backed detail maps. It also precomputes filter rows to avoid slow DataFrame iteration during requests."

$body += H2 "13.12 Query Recommendation Logic"
$body += ImageBlock "13_12_Query_Recommendation_Logic.png"
$body += P "English explanation: The query is decomposed into possible title, actor, genre, country, year, and rating constraints. If a movie title is found, the model scores similar movies. If filters are also present, they constrain the candidate set."

$body += H2 "13.13 Post-ranking MMR"
$body += ImageBlock "13_13_Post_ranking_MMR.png"
$body += P "English explanation: The ranking stage combines model relevance with rating and vote count, then uses MMR to reduce genre redundancy. This improves the final list by keeping strong matches while avoiding repetitive recommendations."

$body += H2 "13.14 Recommendation API"
$body += ImageBlock "13_14_Recommendation_API.png"
$body += P "English explanation: The API validates authentication, checks model availability, reads JSON input, validates query and limit, calls the recommender, and returns JSON to the React app."

$body += H2 "13.15 Taste Profile API"
$body += ImageBlock "13_15_Taste_Profile_API.png"
$body += P "English explanation: Taste answers are converted into weighted genre, country, era, and rating signals. These signals choose a strong seed movie, and the normal recommender generates movies from that seed."

$body += H1 "14. Strengths"
$body += Bullet "Good Arabic normalization improves matching for Arabic spelling variants."
$body += Bullet "Train/test split happens before TF-IDF and SVD fitting, reducing feature leakage."
$body += Bullet "The model uses content, cast, country, title, and plot signals together."
$body += Bullet "RandomForest probabilities are easy to deploy and fast enough for all-vs-one scoring on this dataset size."
$body += Bullet "Ranking combines similarity with quality signals and result diversity."
$body += Bullet "The API exposes health metrics so the frontend/backend can verify model state."

$body += H1 "15. Limitations And Notes"
$body += Bullet "Labels are generated from cosine similarity, not from user behavior or human-labeled similar movies."
$body += Bullet "Precision@K is genre-overlap based, so it measures topical relevance more than true user satisfaction."
$body += Bullet "Saved artifacts contain 2698 deployed train movies while the CSV contains $csvRows rows; the difference comes from the train/test split and filtering/deduplication process."
$body += Bullet "The model does not currently retrain from comments, ratings, or watch-later behavior."
$body += Bullet "Actor/country/genre-only searches are filter-based, not RandomForest similarity scoring."
$body += Bullet "The current frontend displays the results but does not send implicit feedback back into model training."

$body += H1 "16. How To Retrain"
$body += Numbered "Open a terminal in the repository."
$body += Numbered "Go to the training folder."
$body += CodeBlock "cd training`npython train.py"
$body += Numbered "The script writes updated artifacts into training/models."
$body += Numbered "Restart Django so MovieRecommender reloads the new artifacts."
$body += P "If Python is not available in PATH, install/activate the project Python environment first."

$body += H1 "17. Final ML Summary"
$body += P "This is a hybrid Arabic movie recommender: content-based feature engineering creates embeddings, supervised RandomForest pair classification learns similarity probabilities, and ranking helpers improve practical output quality. The deployed model is measured at 94.45% pair-classification accuracy and 97.93% held-out Precision@10 by genre overlap."

$sectPr = "<w:sectPr><w:pgSz w:w=`"12240`" w:h=`"15840`"/><w:pgMar w:top=`"1440`" w:right=`"1440`" w:bottom=`"1440`" w:left=`"1440`" w:header=`"708`" w:footer=`"708`" w:gutter=`"0`"/></w:sectPr>"

$documentXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <w:body>
    $($body -join "`n")
    $sectPr
  </w:body>
</w:document>
"@

$stylesXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="120" w:line="300" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/><w:sz w:val="22"/><w:color w:val="111111"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:qFormat/><w:pPr><w:spacing w:after="160"/></w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/><w:b/><w:sz w:val="40"/><w:color w:val="0B2545"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:qFormat/><w:pPr><w:spacing w:after="180"/></w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/><w:sz w:val="24"/><w:color w:val="555555"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="200"/></w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/><w:b/><w:sz w:val="32"/><w:color w:val="2E74B5"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="280" w:after="140"/></w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/><w:b/><w:sz w:val="26"/><w:color w:val="2E74B5"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="100"/></w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/><w:b/><w:sz w:val="24"/><w:color w:val="1F4D78"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="CodeBlock"><w:name w:val="Code Block"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="120"/></w:pPr><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="18"/><w:color w:val="24292F"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="TableText"><w:name w:val="Table Text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="40" w:line="260" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/><w:sz w:val="20"/></w:rPr></w:style>
  <w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="D9E2F3"/><w:left w:val="single" w:sz="4" w:space="0" w:color="D9E2F3"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="D9E2F3"/><w:right w:val="single" w:sz="4" w:space="0" w:color="D9E2F3"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="D9E2F3"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="D9E2F3"/></w:tblBorders></w:tblPr></w:style>
</w:styles>
"@

$numberingXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:tabs><w:tab w:val="num" w:pos="540"/></w:tabs><w:ind w:left="540" w:hanging="270"/></w:pPr></w:lvl></w:abstractNum>
  <w:abstractNum w:abstractNumId="2"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:tabs><w:tab w:val="num" w:pos="540"/></w:tabs><w:ind w:left="540" w:hanging="270"/></w:pPr></w:lvl></w:abstractNum>
  <w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num>
  <w:num w:numId="2"><w:abstractNumId w:val="2"/></w:num>
</w:numbering>
"@

$contentTypesXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>
"@

$relsXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>
"@

$docRelsXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>
  $($script:imageRels -join "`n  ")
</Relationships>
"@

$coreXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>Arabic Movie Recommender ML Full Explanation</dc:title>
  <dc:creator>Codex</dc:creator>
  <cp:lastModifiedBy>Codex</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">2026-06-27T00:00:00Z</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">2026-06-27T00:00:00Z</dcterms:modified>
</cp:coreProperties>
"@

$appXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>Codex OOXML Builder</Application>
</Properties>
"@

[System.IO.File]::WriteAllText((Join-Path $workDir "[Content_Types].xml"), $contentTypesXml, [System.Text.Encoding]::UTF8)
[System.IO.File]::WriteAllText((Join-Path $workDir "_rels\.rels"), $relsXml, [System.Text.Encoding]::UTF8)
[System.IO.File]::WriteAllText((Join-Path $workDir "word\document.xml"), $documentXml, [System.Text.Encoding]::UTF8)
[System.IO.File]::WriteAllText((Join-Path $workDir "word\styles.xml"), $stylesXml, [System.Text.Encoding]::UTF8)
[System.IO.File]::WriteAllText((Join-Path $workDir "word\numbering.xml"), $numberingXml, [System.Text.Encoding]::UTF8)
[System.IO.File]::WriteAllText((Join-Path $workDir "word\_rels\document.xml.rels"), $docRelsXml, [System.Text.Encoding]::UTF8)
[System.IO.File]::WriteAllText((Join-Path $workDir "docProps\core.xml"), $coreXml, [System.Text.Encoding]::UTF8)
[System.IO.File]::WriteAllText((Join-Path $workDir "docProps\app.xml"), $appXml, [System.Text.Encoding]::UTF8)

if (Test-Path -LiteralPath $outDocx) {
  Remove-Item -LiteralPath $outDocx -Force
}

$zipPath = Join-Path $PSScriptRoot "Arabic_Movie_Recommender_ML_Full_Explanation.zip"
if (Test-Path -LiteralPath $zipPath) {
  Remove-Item -LiteralPath $zipPath -Force
}
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open($zipPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  Get-ChildItem -Path $workDir -Recurse -File | ForEach-Object {
    $relative = $_.FullName.Substring($workDir.Length + 1).Replace("\", "/")
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $relative) | Out-Null
  }
}
finally {
  $zip.Dispose()
}
Move-Item -LiteralPath $zipPath -Destination $outDocx

Write-Host "Created $outDocx"

