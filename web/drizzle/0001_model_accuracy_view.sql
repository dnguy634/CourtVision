-- Custom SQL migration file, put your code below! --CREATE VIEW model_accuracy AS
SELECT model_version,
       date_trunc('week', game_date) AS week,
       COUNT(*)                      AS games_scored,
       ROUND(AVG(abs_error), 2)      AS mae,
       ROUND(AVG(in_range::int), 3)  AS coverage
FROM predictions
WHERE status = 'scored'
GROUP BY 1, 2;