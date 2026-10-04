using System.Linq;
using System.Text.RegularExpressions;

namespace Supermarket.Application.Common;

/// <summary>Deterministic POS to customer display_name cleaner. Never mutates Product.Name.</summary>
public static class ProductDisplayNameCleaner
{
    public readonly record struct CleanResult(string DisplayName, string Confidence, IReadOnlyList<string> Flags);

    private static readonly Dictionary<string, string> BrandMap = new(StringComparer.OrdinalIgnoreCase)
    {
        ["HF"] = "Haldiram's", ["HR"] = "Haldiram's", ["HRN"] = "Haldiram's",
        ["HALDIRAM"] = "Haldiram's", ["HALDIRAMS"] = "Haldiram's",
        ["MM"] = "MM", ["DEEP"] = "Deep", ["SWAD"] = "Swad", ["AMUL"] = "Amul",
        ["TRS"] = "TRS", ["NATCO"] = "Natco", ["HEERA"] = "Heera", ["LAXMI"] = "Laxmi",
        ["BANSI"] = "Bansi", ["PATTU"] = "Pattu", ["CQV"] = "CQV",
        ["SWASTIK"] = "Swastik", ["SWASTICK"] = "Swastik",
        ["AMMAS"] = "Ammas", ["AMMAAS"] = "Ammaas", ["MTR"] = "MTR", ["GITS"] = "Gits",
        ["ASHOKA"] = "Ashoka", ["MDH"] = "MDH", ["EVEREST"] = "Everest", ["CATCH"] = "Catch",
        ["TATA"] = "Tata", ["FORTUNE"] = "Fortune", ["KOHINOOR"] = "Kohinoor",
        ["TRUSPICE"] = "Truspice", ["KATOOMBA"] = "Katoomba", ["AHMED"] = "Ahmed",
        ["PATEL"] = "Patel", ["GARVI"] = "Garvi", ["SURATI"] = "Surati", ["BRAR"] = "Brar",
        ["GE"] = "GE", ["KF"] = "KF", ["OM"] = "OM", ["HC"] = "HC", ["TOP"] = "Top",
        ["ADUKALE"] = "Adukale", ["AMBA"] = "Amba", ["WAGH"] = "Wagh", ["BAKRI"] = "Bakri",
        ["CHERABS"] = "Cherabs",
    };

    private static readonly Dictionary<string, string> AbbrevMap = new(StringComparer.OrdinalIgnoreCase)
    {
        ["MSLA"] = "Masala", ["MASALA"] = "Masala", ["DBL"] = "Double",
        ["PIC"] = "Pickle", ["PICK"] = "Pickle", ["CHIL"] = "Chilli", ["CHILI"] = "Chilli", ["CHILLI"] = "Chilli",
        ["CHLKA"] = "Chilka", ["CHILKA"] = "Chilka",
        ["UDAD"] = "Urad", ["URID"] = "Urad", ["URAD"] = "Urad",
        ["MUNG"] = "Moong", ["MOONG"] = "Moong",
        ["TOOR"] = "Toor", ["TOOVAR"] = "Toor", ["TUVAR"] = "Toor", ["ARHAR"] = "Toor",
        ["MASOOR"] = "Masoor", ["MASUR"] = "Masoor",
        ["CHANA"] = "Chana", ["CHANNA"] = "Chana", ["CHENNA"] = "Chana",
        ["DHAL"] = "Dal", ["DAAL"] = "Dal", ["DAL"] = "Dal",
        ["LTR"] = "L", ["LITRE"] = "L", ["LITER"] = "L",
        ["PCS"] = "pcs", ["PC"] = "pc", ["PKT"] = "Pack", ["PK"] = "Pack",
        ["RTE"] = "Ready to Eat", ["FRZN"] = "Frozen", ["FZ"] = "Frozen", ["ORG"] = "Organic",
        ["WHL"] = "Whole", ["SPL"] = "Special", ["SPCL"] = "Special",
        ["SLT"] = "Salted", ["SLTD"] = "Salted", ["RST"] = "Roasted", ["RSTD"] = "Roasted",
        ["PWD"] = "Powder", ["PWDR"] = "Powder", ["ATTG"] = "Atta",
        ["RAJMA"] = "Rajma", ["RAJMAH"] = "Rajma", ["RASEELA"] = "Raseela",
        ["AUST"] = "Australian", ["DK"] = "Dark", ["GOBI"] = "Gobi",
        ["KULCHA"] = "Kulcha", ["PARATHA"] = "Paratha", ["O"] = "Onion", ["CORIANDER"] = "Coriander",
    };

    private static readonly Regex[] PhrasePatterns =
    [
        new(@"\bINDIA\s*GATE\b", RegexOptions.IgnoreCase | RegexOptions.Compiled),
        new(@"\bEAST\s*END\b", RegexOptions.IgnoreCase | RegexOptions.Compiled),
        new(@"\bLAL\s*QILLA\b", RegexOptions.IgnoreCase | RegexOptions.Compiled),
        new(@"\b24\s*MANTRA\b", RegexOptions.IgnoreCase | RegexOptions.Compiled),
        new(@"\bREADY\s*TO\s*EAT\b", RegexOptions.IgnoreCase | RegexOptions.Compiled),
        new(@"\bWAGH\s*BAKRI\b", RegexOptions.IgnoreCase | RegexOptions.Compiled),
        new(@"\bTOOR\s*DAL\b", RegexOptions.IgnoreCase | RegexOptions.Compiled),
        new(@"\bMOONG\s*DAL\b", RegexOptions.IgnoreCase | RegexOptions.Compiled),
        new(@"\bMUNG\s*DAL\b", RegexOptions.IgnoreCase | RegexOptions.Compiled),
        new(@"\bMASOOR\s*DAL\b", RegexOptions.IgnoreCase | RegexOptions.Compiled),
        new(@"\bCHANA\s*DAL\b", RegexOptions.IgnoreCase | RegexOptions.Compiled),
        new(@"\bURAD\s*DAL\b", RegexOptions.IgnoreCase | RegexOptions.Compiled),
        new(@"\bUDAD\s*DAL\b", RegexOptions.IgnoreCase | RegexOptions.Compiled),
    ];

    private static readonly string[] PhraseReplacements =
    [
        "India Gate", "East End", "Lal Qilla", "24 Mantra", "Ready to Eat", "Wagh Bakri",
        "Toor Dal", "Moong Dal", "Moong Dal", "Masoor Dal", "Chana Dal", "Urad Dal", "Urad Dal",
    ];

    private static readonly HashSet<string> SmallWords = new(StringComparer.OrdinalIgnoreCase)
    { "and", "or", "of", "with", "the", "a", "an", "in", "for", "to" };

    private static readonly HashSet<string> KeepUpper = new(StringComparer.OrdinalIgnoreCase)
    { "MTR", "MDH", "TRS", "CQV", "GE", "KF", "OM", "HC", "MM" };

    public static string ForCustomer(string? displayName, string? rawName)
    {
        if (!string.IsNullOrWhiteSpace(displayName))
        {
            var trimmed = displayName.Trim();
            // Manager-set titles can still be shouty POS strings — re-clean those.
            var letters = trimmed.Where(char.IsLetter).ToArray();
            if (letters.Length > 0)
            {
                var upperRatio = letters.Count(char.IsUpper) / (double)letters.Length;
                if (upperRatio >= 0.55)
                    return Clean(trimmed).DisplayName;
            }
            return trimmed;
        }

        return Clean(rawName).DisplayName;
    }

    public static CleanResult Clean(string? raw)
    {
        var flags = new List<string>();
        if (string.IsNullOrWhiteSpace(raw))
            return new CleanResult("", "low", ["empty"]);

        var t = raw.Trim().Replace('_', ' ').Replace('/', ' ');
        t = Regex.Replace(t, @"[^\w\s.\-']", " ");
        t = NormalizeSizeTokens(t);
        for (var i = 0; i < PhrasePatterns.Length; i++)
            t = PhrasePatterns[i].Replace(t, PhraseReplacements[i]);
        t = Regex.Replace(t, @"\s+", " ").Trim();

        var tokens = t.Split(' ', StringSplitOptions.RemoveEmptyEntries).ToList();
        string? brand = null;
        if (tokens.Count > 0 && BrandMap.TryGetValue(tokens[0], out var brandName))
        {
            brand = brandName;
            tokens = tokens.Skip(1).ToList();
        }

        var outTokens = new List<string>();
        if (brand is not null) outTokens.Add(brand);

        for (var i = 0; i < tokens.Count; i++)
        {
            var tok = tokens[i];
            if (brand is not null)
            {
                var brandKey = brand.ToUpperInvariant().Replace("'S", "").Replace("'", "");
                if (string.Equals(tok, brandKey, StringComparison.OrdinalIgnoreCase))
                    continue;
            }
            outTokens.Add(TitleToken(tok, i));
        }

        var display = string.Join(' ', outTokens);
        display = Regex.Replace(display, @"\s+", " ").Trim();
        display = Regex.Replace(display, @"\b(\d+(?:\.\d+)?)(kg|g|l|ml)\b",
            m => m.Groups[1].Value + m.Groups[2].Value.ToLowerInvariant(), RegexOptions.IgnoreCase);

        var confidence = "high";
        if (Regex.IsMatch(display, @"\b[A-Z]{4,}\b")) { confidence = "medium"; flags.Add("shouty_token"); }
        if (display.Length < 3) { confidence = "low"; flags.Add("too_short"); }
        if (brand is null && tokens.Count > 0 && tokens[0].Length <= 3 && tokens[0].All(char.IsLetter))
        { confidence = "medium"; flags.Add("unknown_short_brand"); }
        if (Regex.IsMatch(display, @"\b(Msla|Dbl|Pic|Chil|Ltr|Gms?)\b", RegexOptions.IgnoreCase))
        { confidence = "low"; flags.Add("abbrev_remaining"); }

        return new CleanResult(display, confidence, flags);
    }

    private static string NormalizeSizeTokens(string text)
    {
        var t = text.ToUpperInvariant();
        t = Regex.Replace(t, @"\b(\d+(?:\.\d+)?)\s*LTRS?\b", "$1L");
        t = Regex.Replace(t, @"\b(\d+(?:\.\d+)?)\s*LITRES?\b", "$1L");
        t = Regex.Replace(t, @"\b(\d+(?:\.\d+)?)\s*LITERS?\b", "$1L");
        t = Regex.Replace(t, @"\b(\d+(?:\.\d+)?)\s*KGS?\b", "$1kg");
        t = Regex.Replace(t, @"\b(\d+(?:\.\d+)?)\s*GMS?\b", "$1g");
        t = Regex.Replace(t, @"\b(\d+(?:\.\d+)?)\s*GRAMS?\b", "$1g");
        t = Regex.Replace(t, @"\b(\d+(?:\.\d+)?)G\b", "$1g");
        t = Regex.Replace(t, @"\b(\d+)\s*PCS?\b", "$1 pcs");
        return t;
    }

    private static string TitleToken(string tok, int index)
    {
        if (Regex.IsMatch(tok, @"^\d+(?:\.\d+)?(?:kg|g|l|ml|pcs?)$", RegexOptions.IgnoreCase))
        {
            var m = Regex.Match(tok, @"^(\d+(?:\.\d+)?)([A-Za-z]+)$");
            if (m.Success) return m.Groups[1].Value + m.Groups[2].Value.ToLowerInvariant();
            return tok;
        }
        if (AbbrevMap.TryGetValue(tok, out var abbr)) return abbr;
        if (BrandMap.TryGetValue(tok, out var brand)) return brand;
        if (index > 0 && SmallWords.Contains(tok)) return tok.ToLowerInvariant();
        if (tok.Length <= 3 && tok.All(char.IsLetter) && KeepUpper.Contains(tok)) return tok.ToUpperInvariant();
        if (tok.Length == 0) return tok;
        return char.ToUpperInvariant(tok[0]) + tok[1..].ToLowerInvariant();
    }
}