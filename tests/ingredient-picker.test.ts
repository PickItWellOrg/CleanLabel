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

	const expected = Array.from({ length: 1000 }, (_, index) => ({
		id: `ingredient-${index + 1}`,
		name: `ingredient ${String(index + 1).padStart(4, "0")}`,
	}));
	expected.push({ id: "ingredient-1001", name: "zahăr" });
	assert.deepEqual(choices, expected);
});
