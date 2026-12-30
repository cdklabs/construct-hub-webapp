export enum CDKType {
  awscdk = "aws-cdk",
  cdktn = "cdktn",
  cdktf = "cdktf",
  cdk8s = "cdk8s",
}

export const CDKTYPE_NAME_MAP = {
  [CDKType.awscdk]: "AWS CDK",
  [CDKType.cdktn]: "CDKTN",
  [CDKType.cdktf]: "CDKTF",
  [CDKType.cdk8s]: "CDK8s",
};

export const CDKTYPE_RENDER_MAP = {
  [CDKType.awscdk]: {
    name: CDKTYPE_NAME_MAP[CDKType.awscdk],
    imgsrc: "/assets/awscdk-icon-v2.png",
  },
  [CDKType.cdk8s]: {
    name: CDKTYPE_NAME_MAP[CDKType.cdk8s],
    imgsrc: "/assets/cdk8s-icon-v2.png",
  },
  [CDKType.cdktn]: {
    name: CDKTYPE_NAME_MAP[CDKType.cdktn],
    imgsrc: "/assets/cdktn-icon.png",
  },
  [CDKType.cdktf]: {
    name: CDKTYPE_NAME_MAP[CDKType.cdktf],
    imgsrc: "/assets/cdktf-icon.png",
  },
};
