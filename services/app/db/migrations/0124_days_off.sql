-- Days off a group adds itself, such as a study day, next to the holidays its
-- region has. Both dates are included.
CREATE TABLE public.days_off (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    tenant_id uuid NOT NULL REFERENCES public.groups (id) ON DELETE CASCADE,
    name text NOT NULL
        CONSTRAINT days_off_name_check CHECK (char_length(name) BETWEEN 1 AND 60),
    start_date date NOT NULL,
    end_date date NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT days_off_dates_check CHECK (start_date <= end_date)
);

CREATE INDEX days_off_tenant_id_end_date_idx ON public.days_off (tenant_id, end_date);

-- Holidays of its region a group has school on. OpenHolidays' answers are not
-- rows of ours, so a holiday is named by its kind and days: it keeps its
-- setting when it is renamed, and counts as a new one when it is moved.
CREATE TABLE public.ignored_holidays (
    tenant_id uuid NOT NULL REFERENCES public.groups (id) ON DELETE CASCADE,
    kind text NOT NULL
        CONSTRAINT ignored_holidays_kind_check CHECK (kind IN ('public', 'school')),
    start_date date NOT NULL,
    end_date date NOT NULL,
    PRIMARY KEY (tenant_id, kind, start_date, end_date)
);
