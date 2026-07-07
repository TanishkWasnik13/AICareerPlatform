const User = require("../models/User");
const https = require("https");

function githubFetch(path, token = null) {
  return new Promise((resolve, reject) => {
    const headers = {
      "User-Agent": process.env.GITHUB_APP_USER_AGENT || "AI-Career-Platform",
      Accept: "application/vnd.github.v3+json",
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    const options = { hostname: "api.github.com", path, headers };
    https
      .get(options, (resp) => {
        let data = "";
        resp.on("data", (chunk) => (data += chunk));
        resp.on("end", () => {
          if (resp.statusCode !== 200) {
            return reject(
              new Error(`GitHub API ${resp.statusCode}: ${data.slice(0, 200)}`),
            );
          }
          resolve(JSON.parse(data));
        });
      })
      .on("error", reject);
  });
}

function githubGraphql(query, variables, token) {
  if (!token) return Promise.reject(new Error("No token for GraphQL"));
  const body = JSON.stringify({ query, variables });
  return new Promise((resolve, reject) => {
    const options = {
      hostname: "api.github.com",
      path: "/graphql",
      method: "POST",
      headers: {
        "User-Agent": process.env.GITHUB_APP_USER_AGENT || "AI-Career-Platform",
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "Content-Length": Buffer.byteLength(body),
      },
    };
    const req = https.request(options, (resp) => {
      let data = "";
      resp.on("data", (c) => (data += c));
      resp.on("end", () => {
        try {
          const j = JSON.parse(data);
          if (j.errors?.length) {
            return reject(
              new Error(j.errors.map((e) => e.message).join("; ")),
            );
          }
          resolve(j.data);
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

const CONTRIBUTIONS_QUERY = `
query($login: String!) {
  user(login: $login) {
    login
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
          }
        }
      }
    }
  }
}`;

function levelFromCount(n) {
  if (n <= 0) return 0;
  if (n <= 3) return 1;
  if (n <= 6) return 2;
  if (n <= 9) return 3;
  return 4;
}

/** Build 52 columns × 7 rows (GitHub-style weeks) for the UI */
function buildContributionGrid(weeks) {
  const cols = [];
  const flatWeeks = weeks || [];
  const start = Math.max(0, flatWeeks.length - 52);
  for (let wi = start; wi < flatWeeks.length; wi++) {
    const days = flatWeeks[wi]?.contributionDays || [];
    const col = [];
    for (let di = 0; di < 7; di++) {
      const d = days[di];
      col.push(d ? levelFromCount(d.contributionCount || 0) : 0);
    }
    cols.push(col);
  }
  while (cols.length < 52) {
    cols.unshift([0, 0, 0, 0, 0, 0, 0]);
  }
  return cols.slice(-52);
}

function statsFromCalendar(weeks) {
  const days = [];
  for (const w of weeks || []) {
    for (const d of w.contributionDays || []) {
      days.push({
        date: d.date,
        count: d.contributionCount || 0,
      });
    }
  }
  days.sort((a, b) => a.date.localeCompare(b.date));
  const activeDays = days.filter((d) => d.count > 0).length;
  let maxStreak = 0;
  let run = 0;
  for (const d of days) {
    if (d.count > 0) {
      run++;
      maxStreak = Math.max(maxStreak, run);
    } else {
      run = 0;
    }
  }
  let currentStreak = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    if (days[i].count > 0) currentStreak++;
    else break;
  }
  const total = days.reduce((s, d) => s + d.count, 0);
  return { activeDays, maxStreak, currentStreak, total };
}

// @desc    Analyze a GitHub profile (public + richer data when OAuth/GitHub token available)
// @route   POST /api/github/analyze
// @access  Private
exports.analyzeGitHub = async (req, res) => {
  try {
    const { username: bodyUser, useLinkedAccount } = req.body;
    const dbUser = await User.findById(req.user.id).select("+githubAccessToken");

    let username =
      typeof bodyUser === "string" ? bodyUser.trim() : "";
    if (useLinkedAccount === true || useLinkedAccount === "true") {
      if (!dbUser.githubUsername) {
        return res.status(400).json({
          success: false,
          message:
            "No GitHub username on your account. Sign in with GitHub or enter a username.",
        });
      }
      username = dbUser.githubUsername;
    }

    if (!username || username.length > 39) {
      return res
        .status(400)
        .json({ success: false, message: "Valid GitHub username is required" });
    }

    if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$/.test(username)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid GitHub username format" });
    }

    const targetLower = username.toLowerCase();
    const linkedLower = (dbUser.githubUsername || "").toLowerCase();
    const sessionToken = dbUser.githubAccessToken || "";
    const isSelf =
      linkedLower === targetLower && sessionToken.length > 0;

    /** Token for GraphQL: session first when viewing own profile, else server PAT */
    const graphToken =
      isSelf && sessionToken
        ? sessionToken
        : process.env.GITHUB_TOKEN || process.env.GITHUB_ANALYSIS_TOKEN || "";

    const profile = await githubFetch(
      `/users/${encodeURIComponent(username)}`,
      graphToken || null,
    );

    let repos;
    if (isSelf) {
      try {
        repos = await githubFetch(
          `/user/repos?per_page=100&sort=updated&affiliation=owner`,
          sessionToken,
        );
      } catch {
        repos = await githubFetch(
          `/users/${encodeURIComponent(username)}/repos?per_page=100&sort=updated`,
          graphToken || null,
        );
      }
    } else {
      repos = await githubFetch(
        `/users/${encodeURIComponent(username)}/repos?per_page=100&sort=updated`,
        graphToken || null,
      );
    }

    const langMap = {};
    let totalSize = 0;
    for (const repo of repos) {
      if (repo.language) {
        langMap[repo.language] =
          (langMap[repo.language] || 0) + (repo.size || 1);
        totalSize += repo.size || 1;
      }
    }

    const langColors = {
      JavaScript: "#f1e05a",
      TypeScript: "#3178c6",
      Python: "#3572A5",
      Java: "#b07219",
      Go: "#00ADD8",
      Rust: "#dea584",
      C: "#555555",
      "C++": "#f34b7d",
      "C#": "#178600",
      Ruby: "#701516",
      PHP: "#4F5D95",
      Swift: "#F05138",
      Kotlin: "#A97BFF",
      HTML: "#e34c26",
      CSS: "#563d7c",
      Shell: "#89e051",
      Dart: "#00B4AB",
      Scala: "#c22d40",
      R: "#198CE7",
    };

    const topLanguages = Object.entries(langMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, size]) => ({
        name,
        pct:
          totalSize > 0 ? Math.round((size / totalSize) * 100) : 0,
        color: langColors[name] || "#94a3b8",
      }));

    const pinnedRepos = [...repos]
      .sort(
        (a, b) =>
          b.stargazers_count +
          b.forks_count -
          (a.stargazers_count + a.forks_count),
      )
      .slice(0, 6)
      .map((r) => ({
        name: r.name,
        desc: r.description || "No description",
        stars: r.stargazers_count,
        forks: r.forks_count,
        lang: r.language || "N/A",
        langColor: langColors[r.language] || "#94a3b8",
        url: r.html_url,
        private: !!r.private,
      }));

    let contributionGrid = Array.from({ length: 52 }, () =>
      Array.from({ length: 7 }, () => 0),
    );
    let totalContributions = 0;
    let totalCommits = 0;
    let totalPRs = 0;
    let totalIssues = 0;
    let activeDays = 0;
    let maxStreak = 0;
    let currentStreak = 0;
    let contributionDataFrom = "none";

    if (graphToken) {
      try {
        const gql = await githubGraphql(
          CONTRIBUTIONS_QUERY,
          { login: username },
          graphToken,
        );
        if (!gql?.user) {
          contributionDataFrom = "error";
        } else {
        const coll = gql.user.contributionsCollection;
        const cal = coll?.contributionCalendar;
        if (cal) {
          contributionGrid = buildContributionGrid(cal.weeks);
          const st = statsFromCalendar(cal.weeks);
          activeDays = st.activeDays;
          maxStreak = st.maxStreak;
          currentStreak = st.currentStreak;
          totalContributions =
            cal.totalContributions ?? st.total ?? 0;
          totalCommits = coll.totalCommitContributions ?? 0;
          totalPRs = coll.totalPullRequestContributions ?? 0;
          totalIssues = coll.totalIssueContributions ?? 0;
          contributionDataFrom = isSelf ? "oauth" : "server_token";
        }
        }
      } catch (gErr) {
        console.warn("[GitHub] GraphQL contributions failed:", gErr.message);
        contributionDataFrom = "error";
      }
    }

    const insights = [];
    if (contributionDataFrom === "none") {
      insights.push(
        "Contribution calendar needs a token: sign in with GitHub (recommended) or set GITHUB_TOKEN in server .env for public graphs.",
      );
    } else if (contributionDataFrom === "error") {
      insights.push(
        "Could not load contribution history from GitHub (rate limit, auth, or API error). Other stats still reflect your repos.",
      );
    }

    if (repos.length >= 20) {
      insights.push(
        `Strong portfolio signal: ${repos.length} repositories (visible to this app).`,
      );
    } else {
      insights.push(
        `${repos.length} visible repositories — keep shipping small focused projects.`,
      );
    }

    if (topLanguages.length >= 3) {
      insights.push(
        `Multi-language footprint: ${topLanguages
          .slice(0, 3)
          .map((l) => l.name)
          .join(", ")}.`,
      );
    }

    const totalStars = repos.reduce((s, r) => s + r.stargazers_count, 0);
    if (totalStars > 10) {
      insights.push(
        `Community traction: ~${totalStars} stars across visible repos.`,
      );
    } else {
      insights.push(
        "Polish READMEs and demos — stars often follow clarity and live links.",
      );
    }

    if (maxStreak > 0) {
      insights.push(
        `Longest contribution streak in the last year: ${maxStreak} day(s).`,
      );
    }
    if (currentStreak > 0) {
      insights.push(`Current streak: ${currentStreak} day(s) with activity.`);
    }

    insights.push(
      "Private repositories only appear if you granted `repo` scope when signing in with GitHub.",
    );

    const privateRepoCount = repos.filter((r) => r.private).length;

    const result = {
      username: profile.login,
      name: profile.name || profile.login,
      avatar: profile.avatar_url,
      bio: profile.bio || "",
      repos: profile.public_repos,
      /** repos returned in this response (includes private when OAuth + scope) */
      visibleRepoCount: repos.length,
      privateRepoCount,
      followers: profile.followers,
      following: profile.following,
      totalContributions,
      contributions: totalContributions,
      totalCommits,
      totalPullRequests: totalPRs,
      totalIssues,
      activeDays,
      maxStreak,
      streak: currentStreak,
      contributionGrid,
      contributionDataFrom,
      linkedGithub: linkedLower === targetLower,
      topLanguages,
      pinnedRepos,
      insights,
      profileUrl: profile.html_url,
    };

    await User.findByIdAndUpdate(req.user.id, { githubUsername: username });

    res.json({ success: true, github: result });
  } catch (error) {
    console.error("GitHub analysis error:", error);
    if (
      String(error.message).includes("404") ||
      String(error.message).includes("Not Found")
    ) {
      return res
        .status(404)
        .json({ success: false, message: "GitHub user not found" });
    }
    res.status(500).json({
      success: false,
      message: error.message || "Error fetching GitHub data",
    });
  }
};
