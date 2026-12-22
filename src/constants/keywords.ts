export const KEYWORD_IGNORE_LIST = new Set(
  [
    "aws-cdk",
    "aws",
    "awscdk",
    "cdk-construct",
    "cdk",
    "cdktf",
    "cdktn",
    "cdk8s",
    "construct",
    "constructs",
  ].map((x) => x.toLocaleLowerCase())
);
