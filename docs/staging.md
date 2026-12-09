# סביבת בדיקות (staging)

פרויקט Supabase שני, חינמי, בשם **Wine Cellar staging** (אזור eu-central-1, מזהה `nafhrjodfwijrprdrrnd`). אין בו משתמשים ואין בו נתונים אמיתיים. הוא קיים כדי שכל migration ירוץ קודם על מסד בענן, לפני האתר החי (ADR 0020, עדכון 1).

## הכלל
**כל migration רץ קודם על staging.** רק אם הוא עבר שם, מעלים אותו לאתר החי.

## איך מעלים migration ל־staging
לא משנים את הקישור של התיקייה הראשית (הוא מצביע על האתר החי). עובדים מתיקייה זמנית שמקושרת ל־staging:

```bash
T=$(mktemp -d) && mkdir -p "$T/supabase"
git archive HEAD supabase/migrations supabase/config.toml | tar -x -C "$T"
cd "$T" && npx supabase link --project-ref nafhrjodfwijrprdrrnd
npx supabase db push --linked --dry-run   # מה ירוץ
npx supabase db push --linked --yes       # להריץ
```

ה־CLI מתחבר עם המשתמש שלך ב־Supabase (`supabase login`), בלי סיסמת המסד. אם צריך חיבור ישיר (`psql` או `--db-url`), הסיסמה נמצאת ב־`.env.local` תחת `STAGING_DB_PASSWORD`, ולא בגיט.

## עצירה אחרי שבוע
בתוכנית החינמית, פרויקט בלי פעילות שבוע נעצר (paused). הנתונים נשמרים. כדי להפעיל אותו מחדש: בלוח הבקרה של Supabase, בפרויקט, לוחצים **Restore project**. זה לוקח כמה דקות, ואז מריצים את הפקודות שלמעלה.

## מה עוד לא מחובר
- **גרסאות Preview ב־Vercel** לא נבנות בכלל (Ignored Build Step), ולכן אין ממשק שמחובר ל־staging. כדי לחבר, צריך משתני סביבה נפרדים ל־Preview ב־Vercel, ובפרויקט השני גם התחברות עם גוגל (כתובת חזרה נוספת ב־Google Cloud). זה הצעד הבא, אם נרצה לבדוק גם ממשק מול staging.
- **ה־CI** בודק migrations על מסד מקומי (pgTAP), לא על staging.
