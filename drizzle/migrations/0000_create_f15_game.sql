CREATE TABLE public.categories (
  id text PRIMARY KEY,
  name text NOT NULL,
  emoji text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0
);

CREATE TABLE public.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id text NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  question_text text NOT NULL,
  answer_text text NOT NULL
);
CREATE INDEX questions_category_id_idx ON public.questions (category_id);

CREATE TABLE public.rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby', 'playing', 'finished')),
  total_rounds integer NOT NULL DEFAULT 10 CHECK (total_rounds BETWEEN 1 AND 50),
  category_ids text[] NOT NULL DEFAULT '{}',
  current_round integer NOT NULL DEFAULT 0,
  current_question_id uuid REFERENCES public.questions(id) ON DELETE SET NULL,
  answer_revealed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX rooms_current_question_id_idx ON public.rooms (current_question_id);

CREATE TABLE public.players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  name text NOT NULL,
  is_host boolean NOT NULL DEFAULT false,
  token_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX players_room_id_idx ON public.players (room_id, created_at);

CREATE TABLE public.room_questions (
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  round integer NOT NULL,
  PRIMARY KEY (room_id, question_id)
);
CREATE INDEX room_questions_question_id_idx ON public.room_questions (question_id);

CREATE TABLE public.score_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  round integer NOT NULL,
  points integer NOT NULL CHECK (points > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX score_events_room_id_idx ON public.score_events (room_id, created_at);
CREATE INDEX score_events_player_id_idx ON public.score_events (player_id);

GRANT ALL ON public.categories, public.questions, public.rooms, public.players, public.room_questions, public.score_events TO service_role;

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.score_events ENABLE ROW LEVEL SECURITY;

-- Data-free "doorbell": tells every device in a room to refetch through the game server.
CREATE FUNCTION public.notify_room_changed() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  rid uuid;
BEGIN
  IF TG_TABLE_NAME = 'rooms' THEN
    IF TG_OP = 'DELETE' THEN rid := OLD.id; ELSE rid := NEW.id; END IF;
  ELSE
    IF TG_OP = 'DELETE' THEN rid := OLD.room_id; ELSE rid := NEW.room_id; END IF;
  END IF;
  PERFORM realtime.send('{}'::jsonb, 'changed', 'room:' || rid::text, false);
  RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.notify_room_changed() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER rooms_notify AFTER INSERT OR UPDATE OR DELETE ON public.rooms
  FOR EACH ROW EXECUTE FUNCTION public.notify_room_changed();
CREATE TRIGGER players_notify AFTER INSERT OR UPDATE OR DELETE ON public.players
  FOR EACH ROW EXECUTE FUNCTION public.notify_room_changed();
CREATE TRIGGER score_events_notify AFTER INSERT OR UPDATE OR DELETE ON public.score_events
  FOR EACH ROW EXECUTE FUNCTION public.notify_room_changed();

INSERT INTO public.categories (id, name, emoji, sort_order) VALUES
  ('geography', 'جغرافيا', '🌍', 1),
  ('history', 'تاريخ', '🏛️', 2),
  ('science', 'علوم', '🔬', 3),
  ('sports', 'رياضة', '⚽', 4),
  ('general', 'ثقافة عامة', '💡', 5),
  ('islam', 'دين إسلامي', '🕌', 6),
  ('literature', 'أدب ولغة', '📚', 7),
  ('tech', 'تقنية', '💻', 8);

INSERT INTO public.questions (category_id, question_text, answer_text) VALUES
  ('geography', 'ما عاصمة أستراليا؟', 'كانبرا'),
  ('geography', 'ما أطول نهر في العالم؟', 'نهر النيل'),
  ('geography', 'ما أكبر قارة في العالم مساحةً؟', 'آسيا'),
  ('geography', 'ما أصغر دولة في العالم مساحةً؟', 'الفاتيكان'),
  ('geography', 'ما أعلى قمة جبلية في العالم؟', 'قمة إيفرست'),
  ('geography', 'ما أكبر صحراء حارة في العالم؟', 'الصحراء الكبرى'),
  ('geography', 'ما عاصمة كندا؟', 'أوتاوا'),
  ('geography', 'ما أكبر محيط في العالم؟', 'المحيط الهادئ'),
  ('geography', 'في أي دولة تقع مدينة البتراء الأثرية؟', 'الأردن'),
  ('geography', 'ما عاصمة اليابان؟', 'طوكيو'),
  ('geography', 'ما أكبر دولة في العالم مساحةً؟', 'روسيا'),
  ('geography', 'ما البحر الذي يفصل بين السعودية ومصر؟', 'البحر الأحمر'),

  ('history', 'في أي عام انتهت الحرب العالمية الثانية؟', '1945'),
  ('history', 'من هو أول الخلفاء الراشدين؟', 'أبو بكر الصديق رضي الله عنه'),
  ('history', 'من القائد الذي فتح القسطنطينية؟', 'السلطان محمد الفاتح'),
  ('history', 'في أي عام تم توحيد المملكة العربية السعودية؟', '1932'),
  ('history', 'من هو مؤسس الدولة الأموية؟', 'معاوية بن أبي سفيان'),
  ('history', 'أي حضارة بنت أهرامات الجيزة؟', 'الحضارة المصرية القديمة (الفرعونية)'),
  ('history', 'من القائد المسلم الذي فتح الأندلس؟', 'طارق بن زياد'),
  ('history', 'في أي عام هبط الإنسان على سطح القمر لأول مرة؟', '1969'),
  ('history', 'ما المدينة التي كانت عاصمة الدولة العباسية؟', 'بغداد'),
  ('history', 'من القائد الذي استعاد القدس من الصليبيين عام 1187م؟', 'صلاح الدين الأيوبي'),
  ('history', 'في أي عام بدأت الحرب العالمية الأولى؟', '1914'),
  ('history', 'من هو أول رئيس للولايات المتحدة الأمريكية؟', 'جورج واشنطن'),

  ('science', 'ما الصيغة الكيميائية للماء؟', 'H2O'),
  ('science', 'ما أقرب كوكب إلى الشمس؟', 'عطارد'),
  ('science', 'كم عدد عظام جسم الإنسان البالغ؟', '206 عظمات'),
  ('science', 'ما الغاز الذي تمتصه النباتات من الهواء لصنع غذائها؟', 'ثاني أكسيد الكربون'),
  ('science', 'ما أكبر كوكب في المجموعة الشمسية؟', 'المشتري'),
  ('science', 'ما أكبر عضو في جسم الإنسان؟', 'الجلد'),
  ('science', 'ما الرمز الكيميائي للذهب؟', 'Au'),
  ('science', 'كم عدد كواكب المجموعة الشمسية؟', '8 كواكب'),
  ('science', 'ما العضو المسؤول عن ضخ الدم في الجسم؟', 'القلب'),
  ('science', 'ما أسرع حيوان بري في العالم؟', 'الفهد'),
  ('science', 'ما الكوكب الملقب بالكوكب الأحمر؟', 'المريخ'),
  ('science', 'عند أي درجة حرارة مئوية يغلي الماء عند مستوى سطح البحر؟', '100 درجة مئوية'),

  ('sports', 'كم عدد لاعبي فريق كرة القدم داخل الملعب؟', '11 لاعباً'),
  ('sports', 'أي منتخب فاز بكأس العالم 2022؟', 'الأرجنتين'),
  ('sports', 'كم دقيقة مدة الوقت الأصلي لمباراة كرة القدم؟', '90 دقيقة'),
  ('sports', 'أي دولة استضافت كأس العالم 2022؟', 'قطر'),
  ('sports', 'كم عدد لاعبي فريق كرة السلة داخل الملعب؟', '5 لاعبين'),
  ('sports', 'كل كم سنة تقام الألعاب الأولمبية الصيفية؟', 'كل 4 سنوات'),
  ('sports', 'ما المنتخب الأكثر فوزاً بكأس العالم لكرة القدم؟', 'البرازيل'),
  ('sports', 'ما الرياضة التي تقام فيها بطولة ويمبلدون؟', 'التنس'),
  ('sports', 'كم عدد حلقات الشعار الأولمبي؟', '5 حلقات'),
  ('sports', 'أي منتخب عربي وصل إلى نصف نهائي كأس العالم 2022؟', 'المغرب'),
  ('sports', 'كم عدد لاعبي فريق الكرة الطائرة داخل الملعب؟', '6 لاعبين'),
  ('sports', 'كم كيلومتراً تقريباً طول سباق الماراثون؟', 'حوالي 42 كيلومتراً'),

  ('general', 'كم عدد ألوان قوس قزح؟', '7 ألوان'),
  ('general', 'ما عملة اليابان؟', 'الين'),
  ('general', 'كم عدد أيام السنة الكبيسة؟', '366 يوماً'),
  ('general', 'ما الحيوان الملقب بسفينة الصحراء؟', 'الجمل'),
  ('general', 'كم عدد قارات العالم؟', '7 قارات'),
  ('general', 'ما أكبر حيوان في العالم؟', 'الحوت الأزرق'),
  ('general', 'من رسم لوحة الموناليزا؟', 'ليوناردو دافنشي'),
  ('general', 'ما اللغة الأكثر انتشاراً كلغة أم في العالم؟', 'الصينية (الماندرين)'),
  ('general', 'كم عدد أضلاع الشكل السداسي؟', '6 أضلاع'),
  ('general', 'ما عملة المملكة المتحدة؟', 'الجنيه الإسترليني'),
  ('general', 'في أي مدينة يقع برج إيفل؟', 'باريس'),
  ('general', 'كم دقيقة في اليوم الواحد؟', '1440 دقيقة'),

  ('islam', 'كم عدد سور القرآن الكريم؟', '114 سورة'),
  ('islam', 'ما أطول سورة في القرآن الكريم؟', 'سورة البقرة'),
  ('islam', 'ما أقصر سورة في القرآن الكريم؟', 'سورة الكوثر'),
  ('islam', 'كم عدد أركان الإسلام؟', '5 أركان'),
  ('islam', 'في أي شهر يصوم المسلمون؟', 'شهر رمضان'),
  ('islam', 'من النبي الذي ابتلعه الحوت؟', 'يونس عليه السلام'),
  ('islam', 'كم عدد الصلوات المفروضة في اليوم والليلة؟', '5 صلوات'),
  ('islam', 'في أي مدينة وُلد النبي محمد ﷺ؟', 'مكة المكرمة'),
  ('islam', 'من النبي الملقب بكليم الله؟', 'موسى عليه السلام'),
  ('islam', 'ما السورة التي لا تبدأ بالبسملة؟', 'سورة التوبة'),
  ('islam', 'كم عدد أركان الإيمان؟', '6 أركان'),
  ('islam', 'ما السورة التي تسمى أم الكتاب؟', 'سورة الفاتحة'),

  ('literature', 'كم عدد حروف اللغة العربية؟', '28 حرفاً'),
  ('literature', 'من الشاعر الملقب بأمير الشعراء؟', 'أحمد شوقي'),
  ('literature', 'من مؤلف كتاب "الأيام"؟', 'طه حسين'),
  ('literature', 'من الأديب العربي الحائز على جائزة نوبل للآداب؟', 'نجيب محفوظ'),
  ('literature', 'ما جمع كلمة "كتاب"؟', 'كُتُب'),
  ('literature', 'من الشاعر صاحب البيت "الخيل والليل والبيداء تعرفني"؟', 'المتنبي'),
  ('literature', 'ما ضد كلمة "الكرم"؟', 'البخل'),
  ('literature', 'من الذي نقل كتاب "كليلة ودمنة" إلى العربية؟', 'ابن المقفع'),
  ('literature', 'ما مفرد كلمة "أطفال"؟', 'طفل'),
  ('literature', 'ما اسم العلم الذي يدرس أوزان الشعر العربي؟', 'علم العروض'),
  ('literature', 'من واضع علم العروض؟', 'الخليل بن أحمد الفراهيدي'),
  ('literature', 'من مؤلف رواية "البؤساء"؟', 'فيكتور هوغو'),

  ('tech', 'من مؤسس شركة مايكروسوفت؟', 'بيل غيتس (مع بول ألن)'),
  ('tech', 'ما الشركة المصنعة لهاتف آيفون؟', 'أبل'),
  ('tech', 'ما نظام تشغيل الهواتف الذي تطوره جوجل؟', 'أندرويد'),
  ('tech', 'من مؤسس فيسبوك؟', 'مارك زوكربيرغ'),
  ('tech', 'ماذا يعني اختصار CPU؟', 'وحدة المعالجة المركزية'),
  ('tech', 'كم بت في البايت الواحد؟', '8 بت'),
  ('tech', 'ما محرك البحث الأكثر استخداماً في العالم؟', 'جوجل'),
  ('tech', 'ماذا يعني اختصار AI؟', 'الذكاء الاصطناعي'),
  ('tech', 'ما الشركة المالكة لمنصة يوتيوب؟', 'جوجل'),
  ('tech', 'ما اسم أول وأشهر عملة رقمية مشفرة؟', 'بيتكوين'),
  ('tech', 'ماذا يعني اختصار USB؟', 'الناقل التسلسلي العام'),
  ('tech', 'ماذا يعني اختصار WWW؟', 'الشبكة العنكبوتية العالمية (World Wide Web)');