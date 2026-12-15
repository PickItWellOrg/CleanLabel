import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { createPostgresFixture } from "./fixtures/postgres";

test("the picker returns ordered ingredient choices after the first 1,000 names", async (t) => {
	const client = await createPostgresFixture(t);
	await client.exec(`
		INSERT INTO ingredients (id, name, description)
		SELECT 'ingredient-' || i, 'ingredient ' || lpad(i::text, 4, '0'), 'Fixture description'
		FROM generate_series(1000, 1, -1) AS i;
		INSERT INTO ingredients (id, name, description)
		VALUES ('ingredient-1001', 'zahăr', 'Sugar');
	`);

	const { ingredientChoicesQueryOptions } = await import(
		"../src/queries/ingredient-queries"
	);
	const queryClient = new QueryClient();
	const choices = await queryClient.fetchQuery(ingredientChoicesQueryOptions());

	assert.deepEqual(choices.at(-1), { id: "ingredient-1001", name: "zahăr" });
	assert.equal(choices.length, 1001);
	assert.deepEqual(choices[0], { id: "ingredient-1", name: "ingredient 0001" });
});
