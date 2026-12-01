INSERT INTO users (username, email, password_hash)
VALUES ('demo', 'demo@stockleague.dev', 'placeholder-until-auth-is-built')
ON CONFLICT (username) DO NOTHING;
