export interface FriendlyError {
  msg: string;
  code: string;
  status: number;
}

export function cozeHttpError(status: number, apiCode?: number | null): FriendlyError {
  if (status === 401 || status === 403 || apiCode === 4100 || apiCode === 4101) {
    return {
      msg: "扣子令牌无效、已过期或没有该工作流的权限，请检查服务端 COZE Token 配置。",
      code: "COZE_UNAUTHORIZED",
      status: 401,
    };
  }
  if (status === 404 || apiCode === 4200) {
    return {
      msg: "未找到该扣子工作流，请确认 COZE_WORKFLOW_ID 正确且工作流已发布。",
      code: "COZE_WORKFLOW_NOT_FOUND",
      status: 404,
    };
  }
  if (status === 429 || apiCode === 4002) {
    return {
      msg: "扣子接口触发频率限制，请稍后重试。本次已创建的任务不会重复创建。",
      code: "COZE_RATE_LIMITED",
      status: 429,
    };
  }
  if (status >= 500) {
    return {
      msg: "扣子服务暂时不可用，请稍后重新查询结果。",
      code: "COZE_UPSTREAM_ERROR",
      status: 502,
    };
  }
  return {
    msg: "扣子工作流请求失败，请检查工作流是否已发布、输入参数是否为 keyword。",
    code: "COZE_REQUEST_FAILED",
    status: 502,
  };
}

export function cozeWorkflowFailed(errorCode?: number | null): FriendlyError {
  return {
    msg: `扣子工作流运行失败${errorCode ? `（错误码 ${errorCode}）` : ""}，请到扣子运行记录查看具体节点错误。`,
    code: "WORKFLOW_FAILED",
    status: 502,
  };
}

export function miniMaxHttpError(
  status: number,
  apiCode?: number | null,
  context: "image" | "video" | "query" = "video",
): FriendlyError {
  if (status === 401 || status === 403 || apiCode === 1004 || apiCode === 2049) {
    return {
      msg: "MiniMax API Key 无效或未授权，请检查服务端 MINIMAX_API_KEY 配置。",
      code: "MINIMAX_UNAUTHORIZED",
      status: 401,
    };
  }
  if (status === 429 || apiCode === 1002 || apiCode === 1039) {
    return {
      msg: "MiniMax 接口触发频率限制，请稍后重试单个请求。",
      code: "MINIMAX_RATE_LIMITED",
      status: 429,
    };
  }
  if (apiCode === 1008) {
    return {
      msg: "MiniMax 账户余额不足，请先充值后再生成媒体。",
      code: "MINIMAX_INSUFFICIENT_BALANCE",
      status: 402,
    };
  }
  if (apiCode === 1033 || apiCode === 1024 || apiCode === 2064) {
    return {
      msg: "MiniMax 服务端繁忙（系统错误），本次没有生成图片或视频，请稍后重试该张或该任务。",
      code: "MINIMAX_SYSTEM_BUSY",
      status: 503,
    };
  }
  if (apiCode === 1026) {
    return {
      msg: "MiniMax 拒绝了输入内容：提示词可能包含敏感信息，请调整文案后重试。",
      code: "MINIMAX_SENSITIVE_INPUT",
      status: 422,
    };
  }
  if (apiCode === 1027) {
    return {
      msg: "MiniMax 生成结果触发内容安全策略，请调整画面描述后重拍。",
      code: "MINIMAX_SENSITIVE_OUTPUT",
      status: 422,
    };
  }
  if (apiCode === 2013) {
    return {
      msg: "MiniMax 请求参数不合法，请检查生成时长、分辨率或提示词长度。",
      code: "MINIMAX_INVALID_PARAMS",
      status: 422,
    };
  }
  if (apiCode === 1001 || status === 504) {
    return {
      msg: "MiniMax 请求超时，请重试。已创建的视频任务可继续查询，不要重复创建。",
      code: "MINIMAX_TIMEOUT",
      status: 504,
    };
  }
  if (status >= 500) {
    return {
      msg: `MiniMax ${context === "image" ? "图片" : "视频"}服务暂时不可用，请稍后重试。`,
      code: "MINIMAX_UPSTREAM_ERROR",
      status: 502,
    };
  }
  return {
    msg: `MiniMax ${context === "image" ? "图片" : "视频"}请求失败，请稍后重试或检查输入内容。`,
    code: "MINIMAX_REQUEST_FAILED",
    status: 502,
  };
}

export function isAbortError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  );
}

export function networkError(context: "coze" | "minimax"): FriendlyError {
  return {
    msg:
      context === "coze"
        ? "无法连接扣子服务，请检查网络后重新查询。已有任务不会被重复创建。"
        : "无法连接 MiniMax 服务，请检查网络后重试。",
    code: "UPSTREAM_NETWORK",
    status: 502,
  };
}
