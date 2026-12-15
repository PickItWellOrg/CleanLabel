ALTER TABLE "user" ADD COLUMN "last_login_at" timestamp;--> statement-breakpoint
-- Record session creation only. Refreshes and sign-outs leave the login intact.
CREATE FUNCTION record_last_login() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
	UPDATE "user"
	SET last_login_at = NEW.created_at
	WHERE id = NEW.user_id
		AND (last_login_at IS NULL OR last_login_at < NEW.created_at);
	RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER session_record_last_login
AFTER INSERT ON "session"
FOR EACH ROW EXECUTE FUNCTION record_last_login();--> statement-breakpoint
UPDATE "user" AS u
SET last_login_at = latest.created_at
FROM (
	SELECT user_id, max(created_at) AS created_at
	FROM "session"
	GROUP BY user_id
) AS latest
WHERE u.id = latest.user_id;
