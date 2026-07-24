-- Together Solutions — Supabase Schema, RLS, Functions
-- Run in: Supabase Dashboard > SQL Editor

-- ============================================================
-- TABLES
-- ============================================================

CREATE TABLE IF NOT EXISTS profiles (
  id            UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email         TEXT UNIQUE NOT NULL,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'Employee'
                CHECK (role IN ('Admin','Assistant','Employee','Intern')),
  department    TEXT DEFAULT '',
  phone         TEXT DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'active'
                CHECK (status IN ('active','inactive','deleted')),
  leave_balance NUMERIC(6,2) DEFAULT 1.00,
  join_date     DATE DEFAULT CURRENT_DATE,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS attendance (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  date                DATE NOT NULL,
  check_in            TEXT,            -- 'HH:MM'
  check_out           TEXT,            -- 'HH:MM'
  duration_mins       INTEGER,
  status              TEXT NOT NULL DEFAULT 'Absent'
                      CHECK (status IN ('Present','Present-Late','Present (Site)','On Leave','Absent','Half Day (Site)')),
  verification_method TEXT DEFAULT 'gps'
                      CHECK (verification_method IN ('gps','site','manual','auto')),
  location            JSONB,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, date)
);

CREATE TABLE IF NOT EXISTS attendance_overrides (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_id UUID REFERENCES attendance(id) ON DELETE SET NULL,
  user_id       UUID NOT NULL REFERENCES profiles(id),
  overridden_by UUID NOT NULL REFERENCES profiles(id),
  new_status    TEXT NOT NULL,
  check_in      TEXT,
  check_out     TEXT,
  reason        TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS leave_requests (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type        TEXT NOT NULL
              CHECK (type IN ('Annual Leave','Paid Leave','Unpaid Leave','Sick Leave','Personal Leave')),
  start_date  DATE NOT NULL,
  end_date    DATE NOT NULL,
  days        INTEGER NOT NULL,
  reason      TEXT,
  status      TEXT NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending','approved','rejected')),
  approved_by UUID REFERENCES profiles(id),
  notes       TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tasks (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title          TEXT NOT NULL,
  description    TEXT,
  priority       TEXT DEFAULT 'medium'
                 CHECK (priority IN ('low','medium','high','critical')),
  status         TEXT DEFAULT 'todo'
                 CHECK (status IN ('todo','inprogress','review','done')),
  assignee_ids   UUID[] DEFAULT '{}',
  created_by     UUID NOT NULL REFERENCES profiles(id),
  due_date       DATE,
  progress       INTEGER DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  tags           TEXT[] DEFAULT '{}',
  parent_task_id UUID REFERENCES tasks(id),
  is_recurring   BOOLEAN DEFAULT FALSE,
  recur_pattern  TEXT,
  created_at     TIMESTAMPTZ DEFAULT NOW(),
  updated_at     TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS task_comments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id    UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES profiles(id),
  content    TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type       TEXT NOT NULL,
  title      TEXT NOT NULL,
  message    TEXT NOT NULL,
  is_read    BOOLEAN DEFAULT FALSE,
  link       TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Schedules: overlapping allowed (no unique constraint on date+user_id)
CREATE TABLE IF NOT EXISTS schedules (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by   UUID NOT NULL REFERENCES profiles(id),
  title        TEXT NOT NULL,
  type         TEXT NOT NULL,
  date         DATE NOT NULL,
  end_date     DATE,
  start_time   TEXT,  -- 'HH:MM'
  end_time     TEXT,  -- 'HH:MM'
  assignee_ids UUID[] DEFAULT '{}',
  location     TEXT,
  notes        TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID REFERENCES profiles(id) ON DELETE SET NULL,
  action     TEXT NOT NULL,
  entity     TEXT,
  entity_id  UUID,
  data       JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- INDEXES
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_attendance_user_date  ON attendance(user_id, date);
CREATE INDEX IF NOT EXISTS idx_attendance_date        ON attendance(date);
CREATE INDEX IF NOT EXISTS idx_leave_user             ON leave_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_leave_status           ON leave_requests(status);
CREATE INDEX IF NOT EXISTS idx_tasks_assignees        ON tasks USING GIN(assignee_ids);
CREATE INDEX IF NOT EXISTS idx_tasks_created_by       ON tasks(created_by);
CREATE INDEX IF NOT EXISTS idx_schedules_date         ON schedules(date);
CREATE INDEX IF NOT EXISTS idx_schedules_assignees    ON schedules USING GIN(assignee_ids);
CREATE INDEX IF NOT EXISTS idx_notifications_user     ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_activity_user          ON activity_logs(user_id, created_at DESC);

-- ============================================================
-- TRIGGERS — updated_at
-- ============================================================
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$;

CREATE TRIGGER trg_profiles_upd    BEFORE UPDATE ON profiles       FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_leave_upd       BEFORE UPDATE ON leave_requests FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_tasks_upd       BEFORE UPDATE ON tasks          FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- TRIGGER — auto-create profile on auth.users INSERT
-- ============================================================
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, name, role, department, phone, status, leave_balance)
  VALUES (
    NEW.id, NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email,'@',1)),
    COALESCE(NEW.raw_user_meta_data->>'role','Employee'),
    COALESCE(NEW.raw_user_meta_data->>'department',''),
    COALESCE(NEW.raw_user_meta_data->>'phone',''),
    'active', 1.00
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ============================================================
-- HELPER FUNCTION — role lookup (used in RLS, cached per query)
-- ponytail: per-row subquery; upgrade to JWT custom claim if throughput matters
-- ============================================================
CREATE OR REPLACE FUNCTION get_my_role()
RETURNS TEXT LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT role FROM profiles WHERE id = auth.uid() AND status = 'active';
$$;

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================
ALTER TABLE profiles            ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance          ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE leave_requests      ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks               ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_comments       ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications       ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedules           ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs       ENABLE ROW LEVEL SECURITY;

-- Profiles
CREATE POLICY "p_read"   ON profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "p_update" ON profiles FOR UPDATE TO authenticated USING (
  id = auth.uid() OR get_my_role() = 'Admin' OR
  (get_my_role() = 'Assistant' AND role IN ('Employee','Intern'))
);
-- INSERT/DELETE handled server-side via service role only

-- Attendance
CREATE POLICY "att_read"   ON attendance FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR get_my_role() IN ('Admin','Assistant'));
CREATE POLICY "att_write"  ON attendance FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() OR get_my_role() IN ('Admin','Assistant'));
CREATE POLICY "att_update" ON attendance FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR get_my_role() IN ('Admin','Assistant'));

-- Overrides: admin/assistant only, via service role in API
CREATE POLICY "ov_all" ON attendance_overrides FOR ALL TO authenticated
  USING (get_my_role() IN ('Admin','Assistant'))
  WITH CHECK (get_my_role() IN ('Admin','Assistant'));

-- Leaves
CREATE POLICY "lv_read"   ON leave_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR get_my_role() IN ('Admin','Assistant'));
CREATE POLICY "lv_insert" ON leave_requests FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "lv_update" ON leave_requests FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR get_my_role() IN ('Admin','Assistant'));

-- Tasks: own (assigned/created) or admin/assistant
CREATE POLICY "t_read"   ON tasks FOR SELECT TO authenticated
  USING (auth.uid() = ANY(assignee_ids) OR created_by = auth.uid() OR get_my_role() IN ('Admin','Assistant'));
CREATE POLICY "t_insert" ON tasks FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());
CREATE POLICY "t_update" ON tasks FOR UPDATE TO authenticated
  USING (auth.uid() = ANY(assignee_ids) OR created_by = auth.uid() OR get_my_role() IN ('Admin','Assistant'));
CREATE POLICY "t_delete" ON tasks FOR DELETE TO authenticated
  USING (created_by = auth.uid() OR get_my_role() IN ('Admin','Assistant'));

-- Task Comments
CREATE POLICY "tc_read"   ON task_comments FOR SELECT TO authenticated USING (true);
CREATE POLICY "tc_insert" ON task_comments FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

-- Notifications: own only (server inserts via service role)
CREATE POLICY "n_read"   ON notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "n_update" ON notifications FOR UPDATE TO authenticated USING (user_id = auth.uid());

-- Schedules: assignee or creator can read; overlapping OK (no UNIQUE constraint)
CREATE POLICY "sc_read"   ON schedules FOR SELECT TO authenticated
  USING (auth.uid() = ANY(assignee_ids) OR created_by = auth.uid() OR get_my_role() IN ('Admin','Assistant'));
CREATE POLICY "sc_insert" ON schedules FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());
CREATE POLICY "sc_delete" ON schedules FOR DELETE TO authenticated
  USING (created_by = auth.uid() OR get_my_role() IN ('Admin','Assistant'));

-- Activity Logs
CREATE POLICY "al_read" ON activity_logs FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR get_my_role() IN ('Admin','Assistant'));

-- ============================================================
-- FUNCTION — mark attendance "On Leave" without overwriting real check-ins
-- KEY FIX: ON CONFLICT ... WHERE check_in IS NULL
-- ============================================================
CREATE OR REPLACE FUNCTION mark_leave_attendance(
  p_user_id   UUID,
  p_start     DATE,
  p_end       DATE
) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE curr DATE := p_start;
BEGIN
  WHILE curr <= p_end LOOP
    IF EXTRACT(DOW FROM curr) NOT IN (0,6) THEN  -- skip weekends
      INSERT INTO attendance (user_id, date, status, verification_method)
      VALUES (p_user_id, curr, 'On Leave', 'auto')
      ON CONFLICT (user_id, date) DO UPDATE
        SET status = 'On Leave'
        WHERE attendance.check_in IS NULL;  -- never overwrite a real check-in
    END IF;
    curr := curr + INTERVAL '1 day';
  END LOOP;
END;
$$;

-- ============================================================
-- FUNCTION — auto clockout at 17:30, called by cron at 23:55
-- ============================================================
CREATE OR REPLACE FUNCTION auto_clockout()
RETURNS INT LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  cnt INT;
  r   RECORD;
BEGIN
  -- Update attendance records
  WITH upd AS (
    UPDATE attendance
    SET check_out = '17:30',
        duration_mins = GREATEST(0,
          (17*60+30) - (
            CAST(split_part(check_in,':',1) AS INT)*60 +
            CAST(split_part(check_in,':',2) AS INT)
          )
        )
    WHERE date = CURRENT_DATE
      AND check_in IS NOT NULL
      AND check_out IS NULL
    RETURNING user_id
  )
  SELECT COUNT(*) INTO cnt FROM upd;

  -- Notify affected users
  INSERT INTO notifications (user_id, type, title, message)
  SELECT a.user_id, 'attendance', 'Auto Clock-Out Applied',
    'You were automatically clocked out at 17:30. Remember to clock out manually tomorrow.'
  FROM attendance a
  WHERE a.date = CURRENT_DATE AND a.check_out = '17:30' AND a.duration_mins IS NOT NULL;

  RETURN cnt;
END;
$$;

-- ============================================================
-- FUNCTION — monthly leave accrual, called by cron on 1st
-- ============================================================
CREATE OR REPLACE FUNCTION accrue_monthly_leaves()
RETURNS INT LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE cnt INT;
BEGIN
  WITH upd AS (
    UPDATE profiles
    SET leave_balance = leave_balance + 1.0,
        updated_at = NOW()
    WHERE status = 'active' AND role IN ('Employee','Assistant','Intern')
    RETURNING id
  )
  SELECT COUNT(*) INTO cnt FROM upd;

  -- Notify each user
  INSERT INTO notifications (user_id, type, title, message)
  SELECT p.id, 'leave', 'Monthly Leave Credited',
    '1 paid leave day has been added. Your new balance is ' || p.leave_balance || ' days.'
  FROM profiles p
  WHERE p.status = 'active' AND p.role IN ('Employee','Assistant','Intern');

  RETURN cnt;
END;
$$;

-- ============================================================
-- GRANTS — expose tables to the Supabase API roles.
-- The Dashboard SQL editor applies these automatically; a raw
-- connection (prisma db execute / psql) does not, so include them
-- explicitly. RLS policies above are the actual access gate.
-- ============================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
