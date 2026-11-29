import { siteConfig, UPSTREAM_REPOSITORY_URL } from "@/config/site";

// AGPL-3.0 に基づくソースコードの提示と、派生元の帰属表示
export function CopyrightSection() {
  return (
    <div className="bg-background py-8">
      <div className="px-4 md:container md:mx-auto">
        <p className="text-sm text-muted-foreground text-center">
          <a
            href={siteConfig.sourceCodeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            ソースコード
          </a>{" "}
          ｜
          <a
            href={UPSTREAM_REPOSITORY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            派生元（action-board）
          </a>{" "}
          ｜{" "}
          <a
            href="https://www.gnu.org/licenses/agpl-3.0.html"
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            GNU Affero General Public License v3.0
          </a>
        </p>
      </div>
    </div>
  );
}
