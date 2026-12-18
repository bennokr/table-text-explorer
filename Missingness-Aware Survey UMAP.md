# Specification: Missingness-Aware Survey UMAP

## Objective
Generate a 2D UMAP visualization of ~10,000 survey respondents across ~120 mixed-type variables, including ~15 sparse open-text fields.

The embedding should capture substantive similarities in responses and semantic themes while minimizing clustering driven by survey routing and missingness.

## 1. Data preparation

- **Numeric/ordinal:** Scale to [0, 1] using defined response ranges.
- **Categorical:** Retain categories; use binary mismatch distance.
- **Multi-select:** Use Jaccard distance.
- **Text:** Embed each nonempty response using a sentence embedding model, prefixed with its question text.
- **Missingness:** Distinguish `answered`, `asked_but_skipped`, and `not_shown` using survey routing rules.
- Preserve original routing variables as features.

## 2. Text representation

For each respondent:

1. Embed each answered question-answer pair separately.
2. L2-normalize individual embeddings.
3. Average available embeddings and L2-normalize the result.
4. If no text is available, assign a missing-text flag, not a zero embedding.

Use cosine distance between pooled respondent embeddings when both have text.

Optionally test question-specific text similarity as an alternative.

## 3. Weighted distance

Build a mixed-type, Gower-like respondent distance with initial block weights:

| Feature block | Weight |
|---|---:|
| Structured categorical/ordinal | 50% |
| Text embeddings | 35% |
| Numeric | 15% |

Compute structured distances only for questions answered by both respondents. Treat `not_shown` as inapplicable, not as a mismatch.

If either respondent has no text, exclude the text block and renormalize over available blocks. Do not impute semantic similarity.

Calibrate component distances to comparable scales before weighting.

## 4. Sparse-overlap correction

Prevent respondents with few comparable answers from appearing artificially similar.

Calculate an evidence score based on the weighted number of shared, answered questions. Incorporate shared text availability.

Apply distance shrinkage:

\[
D^*_{ij}=r_{ij}D_{ij}+(1-r_{ij})D_0
\]

Where:
- \(D_{ij}\): weighted distance over comparable features.
- \(r_{ij}\): reliability score increasing with shared evidence, bounded between 0 and 1.
- \(D_0\): baseline distance calibrated from observed respondent pairs.

For pairs with no comparable features, use \(D_0\) and flag them as unsupported.

Avoid counting routing-induced missingness as a separate feature. Give common cross-branch questions sufficient weight to anchor comparisons across survey pathways.

## 5. UMAP

Compute a symmetric, finite `float32` distance matrix (10,000 × 10,000) and fit:

```python
umap.UMAP(
    metric="precomputed",
    n_neighbors=40,
    min_dist=0.15,
    n_components=2,
    random_state=42
)
```

Test `n_neighbors` = 15, 40, 80 for sensitivity.

## 6. Validation

Generate and compare:

1. Missingness/routing-only UMAP.
2. Structured-response-only UMAP.
3. Combined structured + text UMAP.

Evaluate:
- Nearest-neighbor overlap with missingness-only representation.
- Similarity of actual answers among nearest neighbors.
- Neighborhood stability across UMAP random seeds and parameter settings.
- Associations between 2D position and response counts, routing branches, and substantive survey variables.

## 7. Deliverables

- Reproducible preprocessing and embedding pipeline.
- Configurable feature/block weights and overlap correction.
- Interactive UMAP scatterplot with respondent metadata, question-answer tooltips, color filters, and text-availability indicators.
- Diagnostics comparing the combined embedding against missingness-driven structure.

**Acceptance criterion:** Respondents placed near one another should have demonstrably similar observed answers or semantic content, with sufficient shared evidence. The embedding should not be explained predominantly by survey routing, response counts, or text availability.