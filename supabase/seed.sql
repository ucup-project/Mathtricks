-- ============================================================================
-- MathTricks — Initial Seed Data (4 Categories & 10 Math Tricks)
-- 3 Free Preview tricks and 7 Lifetime Access tricks with answer keys
-- ============================================================================

INSERT INTO public.categories (id, name, slug, sort_order) VALUES
  ('11111111-1111-4111-8111-111111111101', 'Mental Arithmetic', 'mental-arithmetic', 1),
  ('11111111-1111-4111-8111-111111111102', 'Algebra', 'algebra', 2),
  ('11111111-1111-4111-8111-111111111103', 'Fractions & Percentages', 'fractions-percentages', 3),
  ('11111111-1111-4111-8111-111111111104', 'Practical Geometry', 'practical-geometry', 4)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.tricks (id, category_id, title, description, youtube_url, is_free, sort_order, correct_answer) VALUES
  -- Module 1: Mental Arithmetic (3 tricks, 2 Free)
  (
    '22222222-2222-4222-8222-222222222201',
    '11111111-1111-4111-8111-111111111101',
    'Square Any Number Ending in 5 in 3 Seconds',
    '',
    'https://www.youtube.com/watch?v=WUvTyaaNkzM',
    TRUE,
    1,
    '2025'
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    '11111111-1111-4111-8111-111111111101',
    'Multiply Any 2-Digit Number by 11 Instantly in Your Head',
    '',
    'https://youtu.be/fNk_zzaMoSs',
    TRUE,
    2,
    '385'
  ),
  (
    '22222222-2222-4222-8222-222222222203',
    '11111111-1111-4111-8111-111111111101',
    'Fast Multiplication Near 100 Using the Base-100 Complement',
    '',
    'https://www.youtube.com/watch?v=kYB8IZa5AuE',
    FALSE,
    3,
    '9312'
  ),

  -- Module 2: Algebra (3 tricks, 0 Free)
  (
    '22222222-2222-4222-8222-222222222204',
    '11111111-1111-4111-8111-111111111102',
    'Factor Quadratic Equations (a > 1) Without the Quadratic Formula',
    '',
    'https://www.youtube.com/watch?v=spUNpyF58BY',
    FALSE,
    1,
    '(2x+3)(3x+1)'
  ),
  (
    '22222222-2222-4222-8222-222222222205',
    '11111111-1111-4111-8111-111111111102',
    'Cross-Elimination Shortcut for 2-Variable Linear Systems',
    '',
    'https://www.youtube.com/watch?v=aircAruvnKk',
    FALSE,
    2,
    'x=3, y=2 | 3, 2'
  ),
  (
    '22222222-2222-4222-8222-222222222206',
    '11111111-1111-4111-8111-111111111102',
    'Difference of Squares Trick for Rapid Big-Number Products',
    '',
    'https://www.youtube.com/watch?v=mvmuCPvRoWQ',
    FALSE,
    3,
    '2491'
  ),

  -- Module 3: Fractions & Percentages (2 tricks, 1 Free)
  (
    '22222222-2222-4222-8222-222222222207',
    '11111111-1111-4111-8111-111111111103',
    'The Percentage Swap Trick: 16% of 50 Equals 50% of 16',
    '',
    'https://www.youtube.com/watch?v=pTnEG_WGd2Q',
    TRUE,
    1,
    '8'
  ),
  (
    '22222222-2222-4222-8222-222222222208',
    '11111111-1111-4111-8111-111111111103',
    'Butterfly Method for Adding & Comparing Fractions Fast',
    '',
    'https://www.youtube.com/watch?v=e4MSN6IImpI',
    FALSE,
    2,
    '5/8'
  ),

  -- Module 4: Practical Geometry (2 tricks, 0 Free)
  (
    '22222222-2222-4222-8222-222222222209',
    '11111111-1111-4111-8111-111111111104',
    'Master Pythagorean Triples & Scaled Multiples in One Glance',
    '',
    'https://www.youtube.com/watch?v=w-I6XTVZXww',
    FALSE,
    1,
    '13'
  ),
  (
    '22222222-2222-4222-8222-222222222210',
    '11111111-1111-4111-8111-111111111104',
    'Shaded Area Shortcut Using Shift & Mirror Symmetry',
    '',
    'https://www.youtube.com/watch?v=Kp2bYWRQylk',
    FALSE,
    2,
    '16'
  )
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- Promote your account to Admin after signing in:
-- UPDATE public.profiles SET role = 'admin', is_lifetime = true WHERE email = 'admin@mathtricks.app';
-- ============================================================================
