import lunr from "lunr";
import { CatalogSearchSort } from "./constants";
import {
  FILTER_FUNCTIONS,
  mapConstructFrameworks,
  renderAllKeywords,
  SORT_FUNCTIONS,
} from "./util";
import { CDKType } from "../../constants/constructs";
import { Language } from "../../constants/languages";
import { CatalogPackage } from "../package/packages";
import { PackageStats } from "../stats";

const INDEX_FIELDS = {
  AUTHOR_EMAIL: {
    name: "authorEmail",
    boost: 1,
  },
  AUTHOR_NAME: {
    name: "authorName",
    boost: 3,
  },
  DESCRIPTION: {
    name: "description",
    boost: 2,
  },
  NAME: {
    name: "name",
    boost: 5,
  },
  PACKAGE_NAME: {
    name: "packageName",
    boost: 5,
  },
  SCOPE: {
    name: "scope",
    boost: 5,
  },
  TAG_NAMES: {
    name: "tagNames",
    boost: 2,
  },
} as const;

export interface ExtendedCatalogPackage extends CatalogPackage {
  authorEmail?: string;
  authorName?: string;
  constructFrameworks: Map<CDKType, number | null>;
  downloads: number;
  id: string;
  packageName?: string;
  tagNames: lunr.Token[];
  scope?: string;
}

export interface CatalogConstructFrameworks {
  [CDKType.awscdk]: CatalogConstructFrameworkMeta;
  [CDKType.cdktn]: CatalogConstructFrameworkMeta;
  [CDKType.cdktf]: CatalogConstructFrameworkMeta;
  [CDKType.cdk8s]: CatalogConstructFrameworkMeta;
}
export interface CatalogConstructFrameworkMeta {
  pkgCount: number;
  majorVersions: number[];
}

export interface CatalogSearchFilters {
  /**
   * The CDK Output Type to filter by. This functionality is not yet deployed on any BE so the implementation on the client is not final.
   */
  cdkType?: CDKType;
  /**
   * The CDK Type's major version to filter by. This param is ignored if no major is set
   */
  cdkMajor?: number;
  /**
   * A list of languages to filter by. Constructs that are not yet filtered out, will be
   * returned if they support any of the languages in this list.
   */
  languages?: Language[];
  /**
   * A list of keywords to filter by.
   */
  keywords?: string[];
  /**
   * A list of tags to filter by.
   */
  tags?: string[];
}

export type CatalogSearchResults = Map<string, ExtendedCatalogPackage>;

export interface CatalogSearchParams {
  query?: string;
  filters?: CatalogSearchFilters;
  sort?: CatalogSearchSort;
}

export class CatalogSearchAPI {
  private readonly map: CatalogSearchResults;
  private index: lunr.Index;
  /**
   * A map of detected keywords with a key representing the keyword, and a value representing the amount of occurences
   * the keyword has in the catalog.
   */
  public readonly keywords: Map<string, number>;
  /**
   * A map of detected Construct Frameworks which provides a count of libraries for that framework and a set of major versions detected
   */
  public readonly constructFrameworks: CatalogConstructFrameworks;

  constructor(catalogData: CatalogPackage[], stats: PackageStats) {
    const catalogMap = catalogData
      // Packages with the "construct-hub/hide-from-search" keyword are shadow-banned from search results
      .filter(
        (pkg) => !pkg.keywords?.includes("construct-hub/hide-from-search")
      )
      .reduce((map, pkg) => {
        const { author, name, version } = pkg;
        const id = [name, version].join("@");
        const downloads = stats.packages[name]?.downloads?.npm ?? 0;
        let [scope, packageName] = name.split("/");

        if (!packageName) {
          packageName = scope;
        }

        let authorName: string | undefined;
        let authorEmail: string | undefined;

        if (typeof author === "string") {
          authorName = author;
        } else {
          if (author?.name) {
            authorName = author.name;
          }

          if (author?.email) {
            authorEmail = author.email;
          }
        }

        const keywords = renderAllKeywords(pkg);

        map.set(id, {
          ...pkg,
          authorName,
          authorEmail,
          constructFrameworks: mapConstructFrameworks(pkg.metadata),
          keywords,
          downloads,
          id,
          packageName,
          scope,
          tagNames: keywords.map(lunr.tokenizer).flat(),
        });

        return map;
      }, new Map<string, ExtendedCatalogPackage>());

    this.map = this.sort(catalogMap, CatalogSearchSort.PublishDateDesc);

    this.constructFrameworks = this.detectAllConstructFrameworks();
    this.keywords = this.detectKeywords();

    this.index = lunr(function () {
      this.tokenizer.separator = /[\s\-/@]+/;
      this.ref("id");

      for (const key in INDEX_FIELDS) {
        const field = INDEX_FIELDS[key as keyof typeof INDEX_FIELDS];
        this.field(field.name, { boost: field.boost });
      }

      [...catalogMap.values()].forEach((pkg) => {
        const downloadBoost = Math.log(Math.max(pkg.downloads, 1));
        this.add(pkg, { boost: downloadBoost });
      });
    });
  }

  /**
   * Performs a Search against the catalog and returns a Map with results ordered
   * by search score / relevance
   */
  public search(params?: CatalogSearchParams): CatalogSearchResults {
    const { query, filters, sort } = params ?? {};

    let results = query ? this.query(query) : new Map(this.map);

    // TODO: Investigate if we can leverage lunr for filtering
    if (filters) {
      results = this.filter(results, filters);
    }

    results = this.dedup(results);

    if (sort) {
      results = this.sort(results, sort);
    }

    return results;
  }

  /**
   * This calls the index search method and returns a map of results ordered by relevance.
   */
  private query(query: string): CatalogSearchResults {
    let refs: lunr.Index.Result[] = [];

    try {
      let tokenizedQuery = lunr.tokenizer(query);

      if (tokenizedQuery.length > 1) {
        // A large number of libraries include the term cdk within the title - which will lead to an
        // inflated result count. TODO: determine if there are other terms to filter out
        tokenizedQuery = tokenizedQuery.filter(
          (token) => token.toString() !== "cdk"
        );
      }

      refs = this.index.query((q) => {
        q.term(tokenizedQuery, {});
      });
    } catch (e) {
      console.error(e);
    }

    return refs.reduce((packages, { ref }) => {
      const pkg = this.map.get(ref);

      if (pkg) {
        packages.set(ref, pkg);
      }

      return packages;
    }, new Map() as CatalogSearchResults);
  }

  /**
   * Performs a Search against the catalog and returns an array of all packages matching the query.
   */
  public findByName(
    query: string,
    opts?: { dedup?: boolean }
  ): ExtendedCatalogPackage[] {
    const results = [...this.map.values()].filter((pkg) => pkg.name === query);
    const matches = new Array<ExtendedCatalogPackage>();
    for (const pkg of results.values()) {
      if (pkg.name === query) {
        matches.push(pkg);
      }
    }

    if (opts?.dedup) {
      const map = new Map<string, ExtendedCatalogPackage>();

      matches.forEach((pkg) => {
        map.set(pkg.name, pkg);
      });

      return [...this.dedup(map).values()];
    }

    return matches;
  }

  /**
   * Filters query results. Mutates the passed-in map
   */
  private filter(
    results: CatalogSearchResults,
    filters: CatalogSearchFilters
  ): CatalogSearchResults {
    const { cdkType, cdkMajor, keywords, languages, tags } = filters;
    const copiedResults = new Map(results);

    const filterFunctions = [
      FILTER_FUNCTIONS.cdkType(cdkType),
      FILTER_FUNCTIONS.cdkMajor({ cdkType, cdkMajor }),
      FILTER_FUNCTIONS.keywords(keywords),
      FILTER_FUNCTIONS.languages(languages),
      FILTER_FUNCTIONS.tags(tags),
    ].filter(Boolean) as ((pkg: ExtendedCatalogPackage) => boolean)[];

    copiedResults.forEach((result) => {
      let isFiltered = false;

      filterFunctions.forEach((filterFn) => {
        if (!isFiltered && !filterFn(result)) {
          isFiltered = true;
        }
      });

      if (isFiltered) {
        copiedResults.delete(result.id);
      }
    });

    return copiedResults;
  }

  /**
   * Sort filtered results
   */
  private sort(
    results: CatalogSearchResults,
    strategy: CatalogSearchSort
  ): CatalogSearchResults {
    if (strategy) {
      return new Map(
        [...results.entries()].sort(([, p1], [, p2]) =>
          SORT_FUNCTIONS[strategy](p1, p2)
        )
      );
    } else {
      return results;
    }
  }

  /**
   * De-duplicates packages that appear multiple times, keeping the
   * most recently published one.
   */
  private dedup(results: CatalogSearchResults): CatalogSearchResults {
    const dedupedResults: Map<string, ExtendedCatalogPackage> = new Map();

    for (const [_key, pkg] of results) {
      const maybePkg = dedupedResults.get(pkg.name);

      if (
        !maybePkg ||
        new Date(maybePkg.metadata.date) < new Date(pkg.metadata.date)
      ) {
        dedupedResults.set(pkg.name, pkg);
      }
    }

    return dedupedResults;
  }

  /**
   * Creates a map of keywords with values representing the occurence of the keyword within the catalog.
   */
  private detectKeywords() {
    const results = [...this.map.values()].reduce(
      (keywords: Map<string, number>, pkg: ExtendedCatalogPackage) => {
        for (const keyword of renderAllKeywords(pkg)) {
          const entry = keywords.get(keyword);
          keywords.set(keyword, (entry ?? 0) + 1);
        }

        return keywords;
      },
      new Map<string, number>()
    );

    return results;
  }

  /**
   * Creates an object of found construct frameworks in the catalog map.
   * They are indexed by the name of the construct framework and record the count
   * of packages for that framework as well as a list of major versions.
   */
  private detectAllConstructFrameworks() {
    const results: CatalogConstructFrameworks = [...this.map.values()].reduce(
      (frameworks: CatalogConstructFrameworks, pkg: ExtendedCatalogPackage) => {
        const { constructFrameworks } = pkg;

        [...constructFrameworks.entries()]?.forEach(([name, majorVersion]) => {
          if (majorVersion !== undefined) {
            const entry = frameworks[name];

            if (
              majorVersion !== null &&
              !entry.majorVersions.includes(majorVersion)
            ) {
              entry.majorVersions.push(majorVersion);
            }

            entry.pkgCount += 1;
          }
        });

        return frameworks;
      },
      {
        [CDKType.awscdk]: {
          majorVersions: [],
          pkgCount: 0,
        },
        [CDKType.cdk8s]: {
          majorVersions: [],
          pkgCount: 0,
        },
        [CDKType.cdktn]: {
          majorVersions: [],
          pkgCount: 0,
        },
        [CDKType.cdktf]: {
          majorVersions: [],
          pkgCount: 0,
        },
      }
    );

    return results;
  }
}
